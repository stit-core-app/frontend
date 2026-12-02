import { db, setScenario, setupMockApi } from '@/shared/lib/testing'
import { SCENARIOS } from './scenarios'

setupMockApi('authenticated')

function call(method: string, path: string, body?: unknown) {
  return fetch(`/api${path}`, {
    method,
    credentials: 'include',
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
}

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const access = () => db.session.getAll().map((session) => session.access)

describe('вход и сессия', () => {
  it('гость: учётной записи и проектов не видно — 401 в форме ответа бэкенда', async () => {
    setScenario('populated')

    const me = await call('GET', '/users/me')
    expect(me.status).toBe(401)
    expect(await me.json()).toMatchObject({ status: 401, code: 'UNAUTHORIZED' })
    expect((await call('GET', '/projects')).status).toBe(401)
  })

  it('неверная пара — 401, верная — учётная запись в data и пара cookie для следующих запросов', async () => {
    setScenario('populated')

    const denied = await call('POST', '/auth/login', { email: 'me@example.com', password: 'nope' })
    expect(denied.status).toBe(401)
    expect(await denied.json()).toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect(db.session.count()).toBe(0)

    const granted = await call('POST', '/auth/login', {
      email: 'me@example.com',
      password: 'password123',
    })
    expect(granted.status).toBe(200)
    expect(await granted.json()).toEqual({
      data: { id: db.user.getAll()[0]?.id, email: 'me@example.com', name: 'Я', role: 'admin' },
    })
    expect(granted.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^access_token=access-\d+; Path=\/; SameSite=Strict$/),
      expect.stringMatching(/^refresh_token=refresh-\d+; Path=\/; SameSite=Strict$/),
    ])
    expect(await (await call('GET', '/users/me')).json()).toMatchObject({
      data: { email: 'me@example.com', name: 'Я', role: 'admin', status: 'active' },
    })
  })

  it('почта, которой нет, и пустая почта с верным паролем — 401', async () => {
    setScenario('populated')
    const signIn = (email: string) =>
      call('POST', '/auth/login', { email, password: 'password123' })

    expect((await signIn('net-takoj@example.com')).status).toBe(401)
    expect((await signIn('')).status).toBe(401)
    expect(db.session.count()).toBe(0)
  })

  it('обновление меняет пару: прежний доступ больше не входит, новый — входит', async () => {
    const before = access()

    const refreshed = await call('POST', '/auth/refresh')

    expect(refreshed.status).toBe(204)
    expect(access()).toHaveLength(1)
    expect(access()).not.toEqual(before)
    expect((await call('GET', '/users/me')).status).toBe(200)
    expect(document.cookie).not.toContain(`access_token=${before[0]}`)
  })

  it('обновление без живого входа — 401', async () => {
    db.session.deleteMany({ where: {} })

    expect((await call('POST', '/auth/refresh')).status).toBe(401)
  })

  it('выход закрывает вход на сервере и стирает обе cookie', async () => {
    const out = await call('POST', '/auth/logout')

    expect(out.status).toBe(204)
    expect(out.headers.getSetCookie()).toEqual([
      'access_token=; Path=/; Max-Age=0',
      'refresh_token=; Path=/; Max-Age=0',
    ])
    expect(db.session.count()).toBe(0)
    expect((await call('GET', '/users/me')).status).toBe(401)
  })
})

describe('проекты', () => {
  it('GET /projects — страница проектов; ?org= — только проект с этим org', async () => {
    expect(await (await call('GET', '/projects')).json()).toMatchObject({
      page: 1,
      size: 20,
      total: 2,
    })
    expect(await (await call('GET', '/projects?org=stit-core&size=100')).json()).toEqual({
      data: [
        {
          id: idOf('stit-core'),
          org: 'stit-core',
          name: 'stit-core',
          origin: 'builtin',
          state: 'active',
          strategy: 'stit-core/strategy',
          version: 1,
          created_at: '2026-11-29T10:00:00Z',
          updated_at: '2026-11-29T10:00:00Z',
        },
      ],
      page: 1,
      size: 100,
      total: 1,
    })
    expect(await (await call('GET', '/projects?org=net-takogo')).json()).toMatchObject({
      data: [],
      total: 0,
    })
  })

  it('порядок — как у бэкенда: встроенный первым, за ним по имени, при равных — по org', async () => {
    for (const [org, name] of [
      ['zavod-b', 'Завод'],
      ['apteka', 'Аптека'],
      ['zavod-a', 'Завод'],
    ] as const) {
      db.project.create({ id: `id-${org}`, org, name, origin: 'connected', state: 'active' })
    }

    expect(await (await call('GET', '/projects')).json()).toMatchObject({
      data: ['stit-core', 'apteka', 'zavod-a', 'zavod-b', 'klinika'].map((org) => ({ org })),
    })
  })

  it('GET /projects/:id/maps — карты проекта по порядку, доступ, версия и правки', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { position: -1 } })

    const clinic: unknown = await (await call('GET', `/projects/${idOf('klinika')}/maps`)).json()

    // Первой — ссылка на карту по умолчанию встроенного проекта: поля — с его карты, «всего» считает и её.
    expect(clinic).toMatchObject({ page: 1, size: 20, total: 4 })
    expect(clinic).toMatchObject({
      data: [
        {
          map: 'kak-rabotat',
          name: 'Как работать со stit-core',
          status: 'stable',
          default: true,
          link: { project: idOf('stit-core'), org: 'stit-core' },
          folder: { access: 'read-only', read_only_reason: 'встроенный проект кабинета' },
        },
        {
          map: 'zapis-k-vrachu',
          name: 'Запись к врачу',
          ref: 'xpm:map:zapis-k-vrachu',
          status: 'draft',
          modality: 'как есть',
          version: 7,
          folder: {
            access: 'editable',
            sync: 'ok',
            loaded: { at: '2026-11-29T10:00:00Z', by: 'агент' },
          },
          last_change: { at: '2026-11-30 18:40', by: 'агент' },
          pending_count: 2,
          default: false,
        },
        { map: 'dozvon-v-kliniku', pending_count: 0, default: false },
        { map: 'zabor-biomateriala', status: 'stable', default: false },
      ],
    })
    expect(clinic).not.toHaveProperty(['data', 1, 'link'])
    expect(clinic).not.toHaveProperty(['data', 2, 'last_change'])

    const builtin: unknown = await (await call('GET', `/projects/${idOf('stit-core')}/maps`)).json()
    expect(builtin).toMatchObject({
      total: 1,
      data: [
        {
          map: 'kak-rabotat',
          default: true,
          folder: {
            access: 'read-only',
            read_only_reason: 'встроенный проект кабинета',
            sync: 'ok',
          },
        },
      ],
    })
    expect(builtin).not.toHaveProperty(['data', 0, 'folder', 'loaded'])
    expect(builtin).not.toHaveProperty(['data', 0, 'link'])
  })

  it('ссылку открывают через проект, где живёт карта: через проект заказчика её нет', async () => {
    const guide = `/projects/${idOf('stit-core')}/maps/kak-rabotat`

    expect(await (await call('GET', guide)).json()).toMatchObject({ data: { default: true } })
    expect(await (await call('GET', guide)).json()).not.toHaveProperty(['data', 'link'])
    expect((await call('GET', `/projects/${idOf('klinika')}/maps/kak-rabotat`)).status).toBe(404)
  })

  it('карты по умолчанию нет — нет и ссылки', async () => {
    db.map.update({ where: { map: { equals: 'kak-rabotat' } }, data: { default: false } })

    expect(await (await call('GET', `/projects/${idOf('klinika')}/maps`)).json()).toMatchObject({
      total: 3,
      data: [{ map: 'dozvon-v-kliniku' }, { map: 'zabor-biomateriala' }, { map: 'zapis-k-vrachu' }],
    })
  })

  it('модальность в перечне — из паспорта карты: правка паспорта видна и в перечне', async () => {
    const passport = { name: 'Дозвон в клинику', modality: 'гибрид', status: 'draft' }
    db.map.update({
      where: { map: { equals: 'dozvon-v-kliniku' } },
      data: { content: JSON.stringify({ xpm: 4, map: passport, lanes: [], nodes: [] }) },
    })

    expect(await (await call('GET', `/projects/${idOf('klinika')}/maps`)).json()).toMatchObject({
      data: [
        { map: 'kak-rabotat', modality: 'как есть' },
        { map: 'dozvon-v-kliniku', modality: 'гибрид' },
        { map: 'zabor-biomateriala', modality: 'как есть' },
        { map: 'zapis-k-vrachu', modality: 'как есть' },
      ],
    })
  })

  it('нет такого проекта — 404; гостю и с cookie завершённого входа — 401', async () => {
    expect((await call('GET', '/projects/net-takogo/maps')).status).toBe(404)

    db.session.deleteMany({ where: {} })
    expect((await call('GET', `/projects/${idOf('klinika')}/maps`)).status).toBe(401)

    setScenario('populated')
    expect((await call('GET', `/projects/${idOf('klinika')}/maps`)).status).toBe(401)
  })
})

describe('сценарии', () => {
  const clinicMap = () => `/projects/${idOf('klinika')}/maps/zapis-k-vrachu`
  const json = async (path: string): Promise<unknown> => (await call('GET', path)).json()

  it('закрытый список FSD-карты: тринадцать сценариев', () => {
    expect(SCENARIOS).toEqual([
      'empty',
      'populated',
      'overflow-many',
      'loading-initial',
      'error-load',
      'partial-failure',
      'not-found',
      'archived-deleted',
      'read-only',
      'locked',
      'stale',
      'offline',
      'error-action',
    ])
  })

  it('вход — опция: тот же сценарий со входом и без него — одни данные', () => {
    setScenario('locked')
    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).toContain('access_token=access-bootstrap')
    expect(document.cookie).toContain('refresh_token=refresh-bootstrap')

    setScenario('locked', { signedIn: false })
    expect([db.user.count(), db.session.count()]).toEqual([1, 0])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).not.toContain('access_token')

    setScenario('populated', { signedIn: true })
    expect(db.session.count()).toBe(1)
  })

  it('без входа по умолчанию — empty и populated', () => {
    setScenario('empty')
    expect([db.user.count(), db.session.count()]).toEqual([1, 0])

    setScenario('populated')
    expect([db.user.count(), db.session.count()]).toEqual([1, 0])
    expect(document.cookie).not.toContain('access_token')
  })

  it('псевдонимы: authenticated — populated со входом, error — error-load', async () => {
    setScenario('authenticated')
    expect([db.session.count(), db.project.count(), db.map.count()]).toEqual([1, 2, 4])

    setScenario('error')
    expect((await call('GET', '/projects')).status).toBe(500)
    expect((await call('GET', '/users/me')).status).toBe(200)
  })

  it('empty — первый запуск: учётная запись есть, проектов нет', async () => {
    setScenario('empty', { signedIn: true })

    expect([db.user.count(), db.project.count(), db.map.count()]).toEqual([1, 0, 0])
    expect(await json('/projects')).toMatchObject({ data: [], total: 0 })
  })

  it('overflow-many — проектов и карт «Клиники» больше страницы списка в сотню', async () => {
    setScenario('overflow-many')

    expect(await json('/projects?size=100')).toMatchObject({ size: 100, total: 120 })
    expect(await json(`/projects/${idOf('klinika')}/maps?size=100`)).toMatchObject({ total: 150 })
  })

  it('loading-initial — проекты и карты в пути, учётная запись отвечает сразу', async () => {
    setScenario('loading-initial')
    const waiting = new Promise((resolve) => setTimeout(() => resolve('в пути'), 50))

    expect(await Promise.race([call('GET', '/projects'), waiting])).toBe('в пути')
    expect((await call('GET', '/users/me')).status).toBe(200)
  })

  it('error-load — чтение проектов и карт отвечает 500 в форме ответа бэкенда, учётная запись — нет', async () => {
    setScenario('error-load')

    const projects = await call('GET', '/projects')
    expect(projects.status).toBe(500)
    expect(await projects.json()).toMatchObject({ status: 500, code: 'INTERNAL' })
    expect((await call('GET', clinicMap())).status).toBe(500)
    expect((await call('GET', '/users/me')).status).toBe(200)
  })

  it('offline — связи нет: любой запрос к API обрывается', async () => {
    setScenario('offline')

    await expect(call('GET', '/users/me')).rejects.toThrow()
    await expect(
      call('POST', '/auth/login', { email: 'me@example.com', password: 'password123' }),
    ).rejects.toThrow()
  })

  it('error-action — чтение проходит, запись правки отвечает 500', async () => {
    setScenario('error-action')

    expect((await call('GET', clinicMap())).status).toBe(200)
    const write = await call('POST', `${clinicMap()}/changes`, {})
    expect(write.status).toBe(500)
    expect(await write.json()).toMatchObject({ code: 'INTERNAL' })
  })

  it('not-found — проект есть, карты «Запись к врачу» по адресу нет', async () => {
    setScenario('not-found')

    expect(await json(`/projects/${idOf('klinika')}/maps`)).toMatchObject({ total: 3 })
    expect((await call('GET', clinicMap())).status).toBe(404)
  })

  it('archived-deleted — проект «Клиника» в архиве', async () => {
    setScenario('archived-deleted')

    expect(await json('/projects')).toMatchObject({
      data: [
        { org: 'stit-core', state: 'active' },
        { org: 'klinika', state: 'archived' },
      ],
    })
  })

  it('read-only — карты «Клиники» устойчивые, папка открыта только на чтение с причиной', async () => {
    setScenario('read-only')

    expect(await json(clinicMap())).toMatchObject({
      data: {
        status: 'stable',
        folder: {
          access: 'read-only',
          read_only_reason: 'папка стратегии открыта только на чтение',
        },
      },
    })
  })

  it('locked — неразобранные правки агента запирают свои элементы', async () => {
    setScenario('locked')

    expect(await json(clinicMap())).toMatchObject({
      data: {
        pending: [
          { n: 1, refs: ['xpm:point:zapis-k-vrachu/3'] },
          { n: 2, refs: ['xpm:point:zapis-k-vrachu/13.1'] },
        ],
        locked: ['xpm:point:zapis-k-vrachu/3', 'xpm:point:zapis-k-vrachu/13.1'],
      },
    })
  })

  it.each(['partial-failure', 'stale'] as const)(
    '%s — данные и ответы как у populated',
    async (scenario) => {
      setScenario(scenario)

      expect([db.project.count(), db.map.count()]).toEqual([2, 4])
      expect(await json(clinicMap())).toMatchObject({ data: { locked: [] } })
    },
  )
})
