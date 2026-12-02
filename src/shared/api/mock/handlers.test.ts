import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

function call(method: string, path: string, body?: unknown) {
  return fetch(`/api/v1${path}`, {
    method,
    credentials: 'include',
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
}

describe('вход и сессия', () => {
  it('гость: сессии нет — 401', async () => {
    setScenario('populated')

    expect((await call('GET', '/session')).status).toBe(401)
    expect((await call('GET', '/projects/klinika')).status).toBe(401)
  })

  it('неверная пара — 401, верная — сессия и cookie для следующих запросов', async () => {
    setScenario('populated')

    const denied = await call('POST', '/auth/login', { email: 'me@example.com', password: 'nope' })
    expect(denied.status).toBe(401)
    expect(db.session.count()).toBe(0)

    const granted = await call('POST', '/auth/login', {
      email: 'me@example.com',
      password: 'password123',
    })
    expect(granted.status).toBe(200)
    expect(await granted.json()).toMatchObject({ email: 'me@example.com' })
    expect((await call('GET', '/session')).status).toBe(200)
  })

  it('почта, которой нет, и пустая почта с верным паролем — 401', async () => {
    setScenario('populated')
    const signIn = (email: string) =>
      call('POST', '/auth/login', { email, password: 'password123' })

    expect((await signIn('net-takoj@example.com')).status).toBe(401)
    expect((await signIn('')).status).toBe(401)
    expect(db.session.count()).toBe(0)
  })

  it('сценарий authenticated — сессия уже есть; выход её завершает', async () => {
    const session = await call('GET', '/session')
    expect(session.status).toBe(200)
    expect(await session.json()).toMatchObject({ email: 'me@example.com' })

    expect((await call('POST', '/auth/logout')).status).toBe(204)
    expect((await call('GET', '/session')).status).toBe(401)
  })
})

describe('проекты', () => {
  it('GET /projects/:project — проект и только его карты по порядку', async () => {
    const stitCore = await call('GET', '/projects/stit-core')
    expect(stitCore.status).toBe(200)
    expect(await stitCore.json()).toEqual({
      slug: 'stit-core',
      name: 'stit-core',
      maps: [
        {
          slug: 'kak-rabotat',
          name: 'Как работать со stit-core',
          status: 'stable',
          readOnly: true,
        },
      ],
    })

    db.map.update({
      where: { slug: { equals: 'zapis-k-vrachu' } },
      data: { position: -1 },
    })
    const clinic = (await (await call('GET', '/projects/klinika')).json()) as {
      maps: Array<{ slug: string }>
    }
    expect(clinic.maps.map(({ slug }) => slug)).toEqual([
      'zapis-k-vrachu',
      'dozvon-v-kliniku',
      'zabor-biomateriala',
    ])
  })

  it('нет такого проекта — 404; гостю и с cookie завершённой сессии — 401', async () => {
    expect((await call('GET', '/projects/net-takogo')).status).toBe(404)

    db.session.deleteMany({ where: {} })
    expect((await call('GET', '/projects/klinika')).status).toBe(401)

    setScenario('populated')
    expect((await call('GET', '/projects/klinika')).status).toBe(401)
  })
})

describe('сценарии', () => {
  it('error: каждая ручка отвечает 500', async () => {
    setScenario('error')

    for (const [method, path] of [
      ['GET', '/session'],
      ['GET', '/projects/klinika'],
      ['POST', '/auth/login'],
    ] as const) {
      expect((await call(method, path, method === 'POST' ? {} : undefined)).status).toBe(500)
    }
  })

  it('empty — пустая база, populated — пользователь и проекты без сессии', () => {
    setScenario('empty')
    expect([db.user.count(), db.session.count()]).toEqual([0, 0])
    expect([db.project.count(), db.map.count()]).toEqual([0, 0])

    setScenario('populated')
    expect([db.user.count(), db.session.count()]).toEqual([1, 0])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).not.toContain('app_session')
  })

  it('authenticated — один пользователь с сессией, cookie сессии в документе', () => {
    setScenario('authenticated')

    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).toContain('app_session=session-bootstrap')
  })
})
