import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { projectQueryOptions, projectsQueryOptions } from './queries'

setupMockApi('authenticated')

const load = (slug: string) => createTestQueryClient().fetchQuery(projectQueryOptions(slug))
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id

const newMap = {
  status: 'draft',
  modality: 'как есть',
  readOnly: false,
  version: 1,
  pending: 0,
  lastChange: undefined,
}

describe('projectQueryOptions', () => {
  it('проект по org и его карты по порядку, с версией и правками', async () => {
    await expect(load('klinika')).resolves.toEqual({
      id: idOf('klinika'),
      slug: 'klinika',
      name: 'Клиника',
      maps: [
        { ...newMap, slug: 'dozvon-v-kliniku', name: 'Дозвон в клинику' },
        { ...newMap, slug: 'zabor-biomateriala', name: 'Забор биоматериала', status: 'stable' },
        {
          ...newMap,
          slug: 'zapis-k-vrachu',
          name: 'Запись к врачу',
          version: 7,
          pending: 2,
          lastChange: { at: '2026-11-30 18:40', by: 'агент' },
        },
      ],
    })
    await expect(load('stit-core')).resolves.toMatchObject({
      maps: [{ slug: 'kak-rabotat', readOnly: true }],
    })
  })

  it('org уходит параметром, карты спрашивает по id проекта этой базы', async () => {
    const asked: string[] = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      asked.push(`${url.pathname}${url.search}`)
    })

    await load('a/b')
    await load('klinika')
    server.events.removeAllListeners('request:start')

    expect(asked).toEqual([
      '/api/projects?org=a%2Fb&size=100',
      '/api/projects?org=klinika&size=100',
      `/api/projects/${idOf('klinika')}/maps?size=100`,
    ])
  })

  it('проекта с таким org нет — null, а не ошибка', async () => {
    await expect(load('net-takogo')).resolves.toBeNull()
  })

  it('бэкенд без отбора по org отдаёт все проекты — кабинет берёт свой', async () => {
    const all = db.project.getAll().map(({ id, org, name }) => ({ id, org, name }))
    server.use(http.get('/api/projects', () => HttpResponse.json({ data: all })))

    await expect(load('stit-core')).resolves.toMatchObject({ slug: 'stit-core', name: 'stit-core' })
  })

  it('проект пропал между запросами — null', async () => {
    server.use(http.get('/api/projects/:id/maps', () => new HttpResponse(null, { status: 404 })))

    await expect(load('klinika')).resolves.toBeNull()
  })

  it.each([403, 500])('ответ %i — ошибка, а не «проекта нет»', async (status) => {
    server.use(http.get('/api/projects', () => HttpResponse.json(null, { status })))

    await expect(load('klinika')).rejects.toMatchObject({ status })
  })

  it('ответ не по контракту — ошибка разбора', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.json({ data: [{ org: 'klinika' }] })))

    await expect(load('klinika')).rejects.toThrow()
  })

  it('у каждого проекта свой ключ кеша', () => {
    expect(projectQueryOptions('klinika').queryKey).not.toEqual(
      projectQueryOptions('stit-core').queryKey,
    )
  })
})

describe('projectsQueryOptions', () => {
  const loadAll = () => createTestQueryClient().fetchQuery(projectsQueryOptions())
  const view = (org: string, name: string, origin: string, state: string) => ({
    id: `id-${org}`,
    org,
    name,
    origin,
    state,
    strategy: `${org}/strategy`,
    version: 1,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  })
  const answer = (data: unknown[] | null) =>
    http.get('/api/projects', () =>
      HttpResponse.json({ data, page: 1, size: 100, total: data?.length ?? 0 }),
    )

  it('проекты заказчиков — без встроенного учебного проекта', async () => {
    await expect(loadAll()).resolves.toEqual([
      { id: idOf('klinika'), slug: 'klinika', name: 'Клиника', archived: false },
    ])
  })

  it('по имени, по-русски; архивный помечен', async () => {
    server.use(
      answer([
        view('zavod', 'Завод', 'connected', 'active'),
        view('stit-core', 'stit-core', 'builtin', 'active'),
        view('apteka', 'Аптека', 'connected', 'archived'),
        view('bulochnaya', 'Булочная', 'connected', 'active'),
      ]),
    )

    await expect(loadAll()).resolves.toEqual([
      { id: 'id-apteka', slug: 'apteka', name: 'Аптека', archived: true },
      { id: 'id-bulochnaya', slug: 'bulochnaya', name: 'Булочная', archived: false },
      { id: 'id-zavod', slug: 'zavod', name: 'Завод', archived: false },
    ])
  })

  it('одной страницей и без отбора по org; пустой список бэкенд отдаёт как null', async () => {
    let url = ''
    server.use(
      http.get('/api/projects', ({ request }) => {
        url = request.url
        return HttpResponse.json({ data: null, page: 1, size: 100, total: 0 })
      }),
    )

    await expect(loadAll()).resolves.toEqual([])
    expect(new URL(url).search).toBe('?size=100')
  })

  it('строка без признака заказчика и состояния — ошибка разбора', async () => {
    server.use(answer([{ id: 'id-x', org: 'x', name: 'X' }]))

    await expect(loadAll()).rejects.toThrow()
  })
})
