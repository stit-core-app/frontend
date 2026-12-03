import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'
import { projectQueryOptions, projectsQueryOptions } from './queries'

setupMockApi('populated')

const load = (slug: string) => createTestQueryClient().fetchQuery(projectQueryOptions(slug))
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id

const newMap = {
  status: 'draft',
  modality: 'как есть',
  readOnly: false,
  version: 1,
  pending: 0,
  lastChange: undefined,
  isDefault: false,
}

describe('projectQueryOptions', () => {
  it('проект по org и его карты по порядку, с версией и правками; у stit-core — карта по умолчанию', async () => {
    await expect(load('clinic')).resolves.toEqual({
      id: idOf('clinic'),
      slug: 'clinic',
      name: 'Сеть клиник',
      archived: false,
      mapsTotal: 3,
      maps: [
        {
          ...newMap,
          slug: 'zapis-k-vrachu',
          name: 'Запись к врачу',
          version: 7,
          pending: 2,
          lastChange: { at: '2026-11-30 18:40', by: 'агент' },
          purpose:
            'Увидеть, где сеть теряет пациентов между желанием попасть к врачу и заключением на руках, и выбрать участки для переделки записи',
        },
        { ...newMap, slug: 'dozvon-v-kliniku', name: 'Дозвон в клинику' },
        { ...newMap, slug: 'zabor-biomateriala', name: 'Забор биоматериала', status: 'stable' },
      ],
    })
    // «Как работать со stit-core» — по умолчанию и правимая.
    await expect(load('stit-core')).resolves.toMatchObject({
      maps: [
        { ...newMap, slug: 'kak-rabotat', name: 'Как работать со stit-core', isDefault: true },
      ],
    })
  })

  it('org уходит параметром, карты спрашивает по id проекта этой базы', async () => {
    const asked: string[] = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      asked.push(`${url.pathname}${url.search}`)
    })

    await load('a/b')
    await load('clinic')
    server.events.removeAllListeners('request:start')

    expect(asked).toEqual([
      '/api/projects?org=a%2Fb&size=100',
      '/api/projects?org=clinic&size=100',
      `/api/projects/${idOf('clinic')}/maps?size=100`,
    ])
  })

  it('проект в архиве помечен; карт больше страницы — всего из ответа', async () => {
    setScenario('archived-deleted')
    await expect(load('clinic')).resolves.toMatchObject({ archived: true, mapsTotal: 3 })

    setScenario('overflow-many')
    const project = await load('clinic')
    expect(project?.maps).toHaveLength(100)
    expect(project?.mapsTotal).toBe(150)
  })

  it('проекта с таким org нет — null, а не ошибка', async () => {
    await expect(load('net-takogo')).resolves.toBeNull()
  })

  it('бэкенд без отбора по org отдаёт все проекты — кабинет берёт свой', async () => {
    const all = db.project.getAll().map(({ id, org, name, state }) => ({ id, org, name, state }))
    server.use(http.get('/api/projects', () => HttpResponse.json({ data: all })))

    await expect(load('stit-core')).resolves.toMatchObject({ slug: 'stit-core', name: 'stit-core' })
  })

  it('проект пропал между запросами — null', async () => {
    server.use(http.get('/api/projects/:id/maps', () => new HttpResponse(null, { status: 404 })))

    await expect(load('clinic')).resolves.toBeNull()
  })

  it.each([403, 500])('ответ %i — ошибка, а не «проекта нет»', async (status) => {
    server.use(http.get('/api/projects', () => HttpResponse.json(null, { status })))

    await expect(load('clinic')).rejects.toMatchObject({ status })
  })

  it('ответ не по контракту — ошибка разбора', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.json({ data: [{ org: 'clinic' }] })))

    await expect(load('clinic')).rejects.toThrow()
  })

  it('у каждого проекта свой ключ кеша', () => {
    expect(projectQueryOptions('clinic').queryKey).not.toEqual(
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
  // Проект в списке без сведений о картах: правок нет, остальное не пришло.
  const shown = (slug: string, name: string) => ({ id: `id-${slug}`, slug, name, pending: 0 })
  const answer = (data: unknown[] | null) =>
    http.get('/api/projects', () =>
      HttpResponse.json({ data, page: 1, size: 100, total: data?.length ?? 0 }),
    )

  it('встроенные проекты — помечены и в порядке ответа: «stit-core», за ним «Сеть клиник»', async () => {
    await expect(loadAll()).resolves.toEqual({
      projects: [
        {
          id: idOf('stit-core'),
          slug: 'stit-core',
          name: 'stit-core',
          builtin: true,
          archived: false,
          maps: 1,
          pending: 0,
        },
        {
          id: idOf('clinic'),
          slug: 'clinic',
          name: 'Сеть клиник',
          builtin: true,
          archived: false,
          maps: 3,
          pending: 2,
          lastChange: '2026-11-30 18:40',
        },
      ],
      total: 2,
    })
  })

  it('страница меньше списка: всего — из ответа, как есть, со встроенным', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json({
          data: [
            view('zavod', 'Завод', 'connected', 'active'),
            view('stit-core', 'stit-core', 'builtin', 'active'),
          ],
          page: 1,
          size: 2,
          total: 250,
        }),
      ),
    )

    await expect(loadAll()).resolves.toMatchObject({
      projects: [{ slug: 'zavod' }, { slug: 'stit-core', builtin: true }],
      total: 250,
    })
  })

  it('в порядке ответа, без своей сортировки; архивный помечен', async () => {
    server.use(
      answer([
        view('zavod', 'Завод', 'connected', 'active'),
        view('stit-core', 'stit-core', 'builtin', 'active'),
        view('apteka', 'Аптека', 'connected', 'archived'),
        view('bulochnaya', 'Булочная', 'connected', 'active'),
      ]),
    )

    await expect(loadAll()).resolves.toEqual({
      projects: [
        { ...shown('zavod', 'Завод'), builtin: false, archived: false },
        { ...shown('stit-core', 'stit-core'), builtin: true, archived: false },
        { ...shown('apteka', 'Аптека'), builtin: false, archived: true },
        { ...shown('bulochnaya', 'Булочная'), builtin: false, archived: false },
      ],
      total: 4,
    })
  })

  it('одной страницей и без отбора по org; пустой список бэкенд отдаёт как null', async () => {
    let url = ''
    server.use(
      http.get('/api/projects', ({ request }) => {
        url = request.url
        return HttpResponse.json({ data: null, page: 1, size: 100, total: 0 })
      }),
    )

    await expect(loadAll()).resolves.toEqual({ projects: [], total: 0 })
    expect(new URL(url).search).toBe('?size=100')
  })

  it('строка без признака заказчика и состояния — ошибка разбора', async () => {
    server.use(answer([{ id: 'id-x', org: 'x', name: 'X' }]))

    await expect(loadAll()).rejects.toThrow()
  })
})
