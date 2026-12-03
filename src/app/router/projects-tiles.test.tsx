import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { db, HttpResponse, http, server, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

// Плитки сразу у экрана: наблюдатель видимости о каждой плитке говорит «видно».
function onScreen() {
  class Observer {
    readonly #report: IntersectionObserverCallback
    constructor(report: IntersectionObserverCallback) {
      this.#report = report
    }
    observe(target: Element) {
      const entry = { target, isIntersecting: true } as unknown as IntersectionObserverEntry
      this.#report([entry], this as unknown as IntersectionObserver)
    }
    unobserve() {
      return undefined
    }
    disconnect() {
      return undefined
    }
  }
  vi.stubGlobal('IntersectionObserver', Observer)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
}

const CLINIC = '00000000-0000-4000-8000-000000000001'

// Карты «Сети клиник» сверх трёх примера: правленные в разные дни и без правок.
function moreMaps() {
  for (const [position, map, at] of [
    [3, 'vypiska', '2026-12-01 09:00'],
    [4, 'oplata', '2026-11-20 12:00'],
    [5, 'otzyv', null],
  ] as const) {
    db.map.create({
      id: `${CLINIC}/${map}`,
      projectId: CLINIC,
      position,
      map,
      name: `Карта ${map}`,
      status: 'draft',
      readOnly: false,
      default: false,
      version: 1,
      pending: 0,
      lastChangeAt: at,
      lastChangeBy: at === null ? null : 'агент',
      loadedAt: '2026-11-29T10:00:00Z',
    })
  }
}

// Какие карты запросил кабинет целиком — для снимков.
function askedMaps() {
  const asked: string[] = []
  server.events.on('request:start', ({ request }) => {
    const found = /\/maps\/([^/?]+)$/.exec(new URL(request.url).pathname)
    if (found?.[1]) asked.push(decodeURIComponent(found[1]))
  })
  onTestFinished(() => {
    server.events.removeAllListeners('request:start')
  })
  return asked
}

describe('плитки «Проектов»', () => {
  it('карты ссылками — последняя правленная первой, по строке на карту; ссылка открывает карту', async () => {
    onScreen()
    const user = userEvent.setup()
    renderApp('/')

    const tile = within(await screen.findByRole('article', { name: 'Сеть клиник' }))
    const list = await tile.findByRole('list', { name: 'Карты проекта «Сеть клиник»' })
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Запись к врачу',
      'Дозвон в клинику',
      'Забор биоматериала',
    ])
    expect(links[0]).toHaveAttribute('href', '/projects/clinic/maps/zapis-k-vrachu')
    expect(tile.queryByRole('link', { name: /^Все карты/ })).not.toBeInTheDocument()
    expect(
      tile.getByText('3 карты · Последняя правка: 30 ноября · Неразобранные правки: 2'),
    ).toBeInTheDocument()

    await user.click(links[1] ?? document.body)
    expect(
      await screen.findByRole('region', { name: 'Дозвон в клинику' }, { timeout: 3000 }),
    ).toBeInTheDocument()
  })

  it('снимок — карта, правленная последней; карт больше трёх — три ссылками и «Все карты: N»', async () => {
    onScreen()
    moreMaps()
    const asked = askedMaps()
    renderApp('/')

    const tile = within(await screen.findByRole('article', { name: 'Сеть клиник' }))
    const list = await tile.findByRole('list', { name: 'Карты проекта «Сеть клиник»' })
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Карта vypiska', 'Запись к врачу', 'Карта oplata'])
    expect(tile.getByRole('link', { name: 'Все карты: 6' })).toHaveAttribute(
      'href',
      '/projects/clinic',
    )
    await vi.waitFor(() => expect(asked).toContain('vypiska'))
    expect(asked).not.toContain('zapis-k-vrachu')
  })

  it('пунктирная плитка — только пока проектов заказчиков нет; меню — только у проектов заказчиков', async () => {
    onScreen()
    renderApp('/')

    expect(await screen.findByText(/^Здесь появятся проекты заказчиков/)).toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: 'Сеть клиник' })).queryByRole('button'),
    ).not.toBeInTheDocument()
  })

  it('карты проекта не пришли — плитка без снимка и ссылок карт, со сведениями', async () => {
    onScreen()
    server.use(http.get('/api/projects/:id/maps', () => HttpResponse.json(null, { status: 500 })))
    renderApp('/')

    const tile = within(await screen.findByRole('article', { name: 'Сеть клиник' }))
    expect(
      await tile.findByText('3 карты · Последняя правка: 30 ноября · Неразобранные правки: 2'),
    ).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(tile.queryByRole('list', { name: /^Карты проекта/ })).not.toBeInTheDocument(),
    )
  })
})
