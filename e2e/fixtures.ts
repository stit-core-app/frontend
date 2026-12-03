import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { getResponse, type RequestHandler } from 'msw'
import { db } from '../src/shared/api/mock/db'
import { buildHandlers } from '../src/shared/api/mock/handlers'
import {
  ACCESS_COOKIE,
  loadScenario,
  REFRESH_COOKIE,
  type Scenario,
  type ScenarioOptions,
} from '../src/shared/api/mock/scenarios'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.map': 'application/json',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}

// config.js на старте пишет образ, а не сборка: дым идёт в режиме real, даже когда сборка взяла VITE_API_MODE=mock
// из локального .env.
const RUNTIME_CONFIG = "window.__APP_CONFIG__ = { API_MODE: 'real' }\n"

interface Server {
  origin: string
  scenario: (name: Scenario, options?: ScenarioOptions) => void
  unhandled: string[]
  close: () => Promise<void>
}

// Сервер дыма — как кабинет за edge: статика prod-сборки (адрес вне её файлов — index.html для клиентского
// роутера), /api того же origin — обработчики и сценарии mock-слоя, база — в памяти сервера. Порт даёт система.
async function startServer(dist: string): Promise<Server> {
  if (!existsSync(resolve(dist, 'index.html'))) {
    throw new Error(`нет ${dist}/index.html — дым идёт по prod-сборке: сначала pnpm build`)
  }
  let handlers: RequestHandler[] = []
  const unhandled: string[] = []
  const scenario = (name: Scenario, options: ScenarioOptions = {}) => {
    loadScenario(db, name, options)
    handlers = buildHandlers(db, name)
  }
  scenario('empty', { signedIn: false })

  async function api(request: IncomingMessage, response: ServerResponse, url: URL) {
    const headers = new Headers()
    for (const [name, value] of Object.entries(request.headers)) {
      for (const item of [value ?? []].flat()) headers.append(name, item)
    }
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const method = request.method ?? 'GET'
    const body = method === 'GET' || method === 'HEAD' ? null : Buffer.concat(chunks).toString()
    const mocked = await getResponse(handlers, new Request(url, { method, headers, body }), {
      baseUrl: url.origin,
    })
    if (!mocked) {
      unhandled.push(`${method} ${url.pathname}`)
      response.writeHead(404).end()
      return
    }
    // «Нет связи» — сервер рвёт соединение без ответа, как упавшая сеть: запрос в браузере падает.
    if (mocked.type === 'error') {
      response.destroy()
      return
    }
    const cookies = mocked.headers.getSetCookie()
    response.writeHead(mocked.status, {
      ...Object.fromEntries([...mocked.headers].filter(([name]) => name !== 'set-cookie')),
      ...(cookies.length > 0 && { 'set-cookie': cookies }),
    })
    response.end(Buffer.from(await mocked.arrayBuffer()))
  }

  function file(response: ServerResponse, url: URL) {
    const path = resolve(dist, `.${decodeURIComponent(url.pathname)}`)
    const found = path.startsWith(`${dist}${sep}`) && existsSync(path) && statSync(path).isFile()
    if (!found && url.pathname.startsWith('/assets/')) {
      response.writeHead(404).end()
      return
    }
    const served = found ? path : resolve(dist, 'index.html')
    response.writeHead(200, {
      'content-type': TYPES[extname(served)] ?? 'application/octet-stream',
    })
    response.end(readFileSync(served))
  }

  async function respond(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', `http://${request.headers.host}`)
    if (url.pathname.startsWith('/api/')) await api(request, response, url)
    else if (url.pathname === '/config.js') {
      response.writeHead(200, { 'content-type': TYPES['.js'] }).end(RUNTIME_CONFIG)
    } else file(response, url)
  }

  const server = createServer((request, response) => {
    respond(request, response).catch((error: unknown) => {
      if (!response.headersSent) response.writeHead(500)
      response.end(String(error))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  if (address === null || typeof address === 'string')
    throw new Error('сервер дыма не получил порт')
  return {
    origin: `http://127.0.0.1:${address.port}`,
    scenario,
    unhandled,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections()
        server.close(() => done())
      }),
  }
}

interface MockApi {
  // Сценарий mock-слоя на сервере; сессию сценария браузер получает cookie — как в mock-режиме.
  scenario: (name: Scenario, options?: ScenarioOptions) => Promise<void>
}

// Второй аргумент фикстуры — provide, а не use из документации Playwright: use правило хуков React принимает за хук.
export const test = base.extend<{ server: Server; api: MockApi }, { dist: string }>({
  dist: [resolve(import.meta.dirname, '../dist'), { scope: 'worker' }],
  // Сервер на тест: чистая база и свой порт — тесты не делят состояние и идут параллельно.
  server: async ({ dist }, provide) => {
    const server = await startServer(dist)
    await provide(server)
    await server.close()
    expect(server.unhandled, 'запросы к API без обработчика').toEqual([])
  },
  baseURL: async ({ server }, provide) => {
    await provide(server.origin)
  },
  api: async ({ server, context }, provide) => {
    await provide({
      scenario: async (name, options) => {
        server.scenario(name, options)
        // Пара cookie входа — как у бэкенда; их читают обработчики mock-слоя.
        await context.addCookies(
          db.session.getAll().flatMap((session) => [
            { name: ACCESS_COOKIE, value: session.access, url: server.origin },
            { name: REFRESH_COOKIE, value: session.refresh, url: server.origin },
          ]),
        )
      },
    })
  },
})

// Карта с подробностями в 75 %, начало карты — в углу окна с полем 24: вид, на котором проверяют знаки, подписи и
// блоки. Вход на карту — общим видом; первое включение подробностей ставит 75 %, а угол — прокрутка окна: угол карты
// стоит в 1600, 1000 листа.
export async function detailsAtStart(page: Page, map = 'Запись к врачу') {
  const details = page.getByRole('button', { name: 'Подробности' })
  await details.click()
  await expect(details).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.xpm-map')).not.toHaveAttribute('data-fold')
  const scale = page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('status')
  await expect(scale).toHaveText('75 %')
  await page.getByRole('region', { name: map }).evaluate((frame) => frame.scrollTo(1576, 976))
}

// Подсказка появляется с подъёмом: её место меряют, когда он кончился, — по её анимациям, а не по часам.
export async function settled(tip: Locator) {
  await tip.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished)),
  )
}

export { expect }
