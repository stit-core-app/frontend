import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { routerDefaults } from '@/app/router/defaults'
import { routeTree } from '@/app/router/routeTree.gen'
import { renderApp, setupSmallMap } from '@/app/testing'
import { type SaveStatus, useSaveStatus } from '@/entities/change'
import {
  createTestQueryClient,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

const MAP = '/projects/clinic/maps/zapis-k-vrachu'
const UNWRITTEN: SaveStatus = { kind: 'failed', failure: 'failed' }

afterEach(() => {
  act(() => useSaveStatus.getState().setStatus({ kind: 'idle' }))
})

const recording = (status: SaveStatus) => act(() => useSaveStatus.getState().setStatus(status))
const help = () =>
  within(screen.getByRole('navigation', { name: 'Разделы' })).getByRole('link', { name: 'Помощь' })
const where = (router: { state: { location: { pathname: string } } }) =>
  router.state.location.pathname

function open(path = MAP) {
  return { ...renderApp(path), user: userEvent.setup() }
}

// Вопрос браузера при закрытии вкладки вешает история браузера, у истории в памяти его нет.
function openInBrowser(path: string) {
  window.history.replaceState(null, '', path)
  const queryClient = createTestQueryClient()
  const history = createBrowserHistory()
  const router = createRouter({ ...routerDefaults, routeTree, context: { queryClient }, history })
  onTestFinished(() => {
    history.destroy()
    window.history.replaceState(null, '', '/')
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, user: userEvent.setup() }
}

const unload = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('уход с незаписанной правкой', () => {
  it('ссылка с карты переспрашивает; «Остаться» и Esc оставляют на карте', async () => {
    const { user, router } = open()
    await screen.findByRole('region', { name: 'Запись к врачу' })
    recording(UNWRITTEN)

    await user.click(help())
    const dialog = await screen.findByRole('dialog', { name: 'Уйти без правки?' })
    expect(dialog).toHaveAccessibleDescription('Если уйти сейчас, правка пропадёт: её не записали')
    expect(within(dialog).getByRole('button', { name: 'Остаться' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(where(router)).toBe(MAP)

    await user.click(help())
    await user.click(await screen.findByRole('button', { name: 'Остаться' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(where(router)).toBe(MAP)
  })

  it('«Уйти без правки» уводит, и строка записи о правке больше не говорит', async () => {
    const { user, router } = open()
    await screen.findByRole('region', { name: 'Запись к врачу' })
    recording(UNWRITTEN)

    await user.click(help())
    await user.click(await screen.findByRole('button', { name: 'Уйти без правки' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
    expect(where(router)).toBe('/learning')
    expect(useSaveStatus.getState().status).toEqual({ kind: 'idle' })
  })

  it('вернулись на карту — на ней записанное: брошенной правки нет', async () => {
    server.use(http.post('/api/projects/:id/maps/:map/changes', () => HttpResponse.error()))
    const { user, router, queryClient } = open()
    // Карта свежая, как в кабинете: вернувшись к ней сразу, её берут из кеша, не спрашивая сервер.
    queryClient.setQueryDefaults(['xpm-map'], { staleTime: Infinity })
    const region = await screen.findByRole('region', { name: 'Запись к врачу' })
    await user.click(screen.getByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    await user.keyboard('{Enter}')
    await user.type(await screen.findByRole('textbox', { name: 'Имя точки' }), 'Звонок{Enter}')
    expect(
      await within(region).findByRole('button', { name: 'Точка «Звонок»' }),
    ).toBeInTheDocument()

    await user.click(help())
    await user.click(await screen.findByRole('button', { name: 'Уйти без правки' }))
    await screen.findByRole('heading', { level: 1, name: 'База знаний' })
    act(() => router.history.back())
    const again = await screen.findByRole('region', { name: 'Запись к врачу' })
    expect(within(again).getByRole('button', { name: 'Точка «Выбор»' })).toBeInTheDocument()
    expect(within(again).queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument()
  })

  it('правка пишется — так и сказано; внутри карты и без правки — без вопроса', async () => {
    const { user, router } = open()
    const region = await screen.findByRole('region', { name: 'Запись к врачу' })
    recording({ kind: 'saving' })

    await user.click(within(region).getByRole('button', { name: 'Точка «Выбор»' }))
    expect(where(router)).toBe(`${MAP}/elements/point-1`)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(help())
    expect(await screen.findByRole('dialog')).toHaveAccessibleDescription(
      'Если уйти сейчас, правка пропадёт: она ещё записывается',
    )
    await user.click(screen.getByRole('button', { name: 'Остаться' }))

    recording({ kind: 'written', at: new Date() })
    await user.click(help())
    expect(await screen.findByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('без незаписанной правки переход не ждёт ответа: адрес меняется сразу', async () => {
    const { router } = open()
    await screen.findByRole('region', { name: 'Запись к врачу' })

    act(() => router.history.push(`${MAP}/elements/point-1`))
    expect(router.history.location.pathname).toBe(`${MAP}/elements/point-1`)
    act(() => router.history.push('/learning'))
    expect(router.history.location.pathname).toBe('/learning')
    expect(await screen.findByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
  })

  it('правка записалась, пока спрашивали, — терять нечего: уход продолжается сам', async () => {
    const { user, router } = open()
    await screen.findByRole('region', { name: 'Запись к врачу' })
    recording({ kind: 'saving' })

    await user.click(help())
    expect(await screen.findByRole('dialog', { name: 'Уйти без правки?' })).toBeVisible()
    recording({ kind: 'written', at: new Date() })
    expect(await screen.findByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(where(router)).toBe('/learning')
  })

  it('другая карта проекта из шапки — тоже уход с карты', async () => {
    const { user, router } = open()
    await screen.findByRole('region', { name: 'Запись к врачу' })
    recording(UNWRITTEN)

    await user.click(screen.getByRole('button', { name: /^Карта: Запись к врачу/ }))
    const maps = within(screen.getByRole('navigation', { name: 'Сеть клиник' }))
    await user.click(maps.getByRole('link', { name: /^Забор биоматериала/ }))
    await user.click(await screen.findByRole('button', { name: 'Уйти без правки' }))
    await screen.findByRole('heading', { level: 1, name: 'Карта «Забор биоматериала»' })
    expect(where(router)).toBe('/projects/clinic/maps/zabor-biomateriala')
  })

  it('закрытие вкладки и перезагрузку спрашивает браузер — с незаписанной правкой и только на карте', async () => {
    const { user } = openInBrowser(MAP)
    await screen.findByRole('region', { name: 'Запись к врачу' })
    expect(unload()).toBe(false)
    recording(UNWRITTEN)
    expect(unload()).toBe(true)

    // Ушли без правки, пока она писалась: браузеру спрашивать не о чем.
    recording({ kind: 'saving' })
    await user.click(help())
    await user.click(await screen.findByRole('button', { name: 'Уйти без правки' }))
    await screen.findByRole('heading', { level: 1, name: 'База знаний' })
    expect(window.location.pathname).toBe('/learning')
    expect(useSaveStatus.getState().status).toEqual({ kind: 'saving' })
    expect(unload()).toBe(false)
  })
})
