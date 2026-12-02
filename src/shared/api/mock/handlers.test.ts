import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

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

  it('GET /projects/:id/maps — карты проекта по порядку, доступ, версия и правки', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { position: -1 } })

    const clinic: unknown = await (await call('GET', `/projects/${idOf('klinika')}/maps`)).json()

    expect(clinic).toMatchObject({ page: 1, size: 20, total: 3 })
    expect(clinic).toMatchObject({
      data: [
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
        },
        { map: 'dozvon-v-kliniku', pending_count: 0 },
        { map: 'zabor-biomateriala', status: 'stable' },
      ],
    })
    expect(clinic).not.toHaveProperty(['data', 1, 'last_change'])

    const builtin: unknown = await (await call('GET', `/projects/${idOf('stit-core')}/maps`)).json()
    expect(builtin).toMatchObject({
      data: [
        {
          map: 'kak-rabotat',
          folder: {
            access: 'read-only',
            read_only_reason: 'встроенный проект кабинета',
            sync: 'ok',
          },
        },
      ],
    })
    expect(builtin).not.toHaveProperty(['data', 0, 'folder', 'loaded'])
  })

  it('модальность в перечне — из паспорта карты: правка паспорта видна и в перечне', async () => {
    const passport = { name: 'Дозвон в клинику', modality: 'гибрид', status: 'draft' }
    db.map.update({
      where: { map: { equals: 'dozvon-v-kliniku' } },
      data: { content: JSON.stringify({ xpm: 4, map: passport, lanes: [], nodes: [] }) },
    })

    expect(await (await call('GET', `/projects/${idOf('klinika')}/maps`)).json()).toMatchObject({
      data: [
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
  it('error: каждая ручка отвечает 500', async () => {
    setScenario('error')

    for (const [method, path] of [
      ['GET', '/users/me'],
      ['GET', '/projects'],
      ['POST', '/auth/login'],
    ] as const) {
      expect((await call(method, path, method === 'POST' ? {} : undefined)).status).toBe(500)
    }
  })

  it('empty — пустая база, populated — пользователь и проекты без входа', () => {
    setScenario('empty')
    expect([db.user.count(), db.session.count()]).toEqual([0, 0])
    expect([db.project.count(), db.map.count()]).toEqual([0, 0])

    setScenario('populated')
    expect([db.user.count(), db.session.count()]).toEqual([1, 0])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).not.toContain('access_token')
  })

  it('authenticated — один пользователь с входом, пара cookie в документе', () => {
    setScenario('authenticated')

    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).toContain('access_token=access-bootstrap')
    expect(document.cookie).toContain('refresh_token=refresh-bootstrap')
  })
})
