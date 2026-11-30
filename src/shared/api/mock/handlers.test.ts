import { db, setScenario, setupMockApi } from '@/shared/lib/testing'
import { makeTodo, makeUser } from './seeds/factories'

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
    expect((await call('GET', '/todos')).status).toBe(401)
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

  it('кабинет входит по логину: чужой пароль, email вместо логина и пустой логин — 401', async () => {
    setScenario('populated')
    const signIn = (login: string, password: string) =>
      call('POST', '/auth/login', { login, password })

    expect((await signIn('analitik', 'nope')).status).toBe(401)
    expect((await signIn('me@example.com', 'password123')).status).toBe(401)
    expect((await signIn('', 'password123')).status).toBe(401)
    expect(db.session.count()).toBe(0)

    const granted = await signIn('analitik', 'password123')
    expect(granted.status).toBe(200)
    expect(await granted.json()).toMatchObject({ email: 'me@example.com' })
  })

  it('сценарий authenticated — сессия уже есть; выход её завершает', async () => {
    const session = await call('GET', '/session')
    expect(session.status).toBe(200)
    expect(await session.json()).toMatchObject({ email: 'me@example.com' })

    expect((await call('POST', '/auth/logout')).status).toBe(204)
    expect((await call('GET', '/session')).status).toBe(401)
  })
})

describe('задачи', () => {
  it('GET отдаёт только задачи вошедшего пользователя', async () => {
    const stranger = makeUser(db)
    makeTodo(db, stranger.id)

    const todos = (await (await call('GET', '/todos')).json()) as Array<{ id: string }>

    expect(todos).toHaveLength(3)
    expect(db.todo.count()).toBe(4)
  })

  it('POST создаёт задачу владельцу сессии — 201 и запись по контракту', async () => {
    const response = await call('POST', '/todos', { title: 'Новая' })

    expect(response.status).toBe(201)
    const todo = (await response.json()) as { id: string }
    expect(todo).toMatchObject({ title: 'Новая', done: false })
    expect(db.todo.findFirst({ where: { id: { equals: todo.id } } })?.ownerId).toBe(
      db.user.findFirst({ where: { email: { equals: 'me@example.com' } } })?.id,
    )
  })

  it('гостю POST отвечает 401 и задачу не создаёт', async () => {
    setScenario('populated')

    expect((await call('POST', '/todos', { title: 'Новая' })).status).toBe(401)
    expect(db.todo.count()).toBe(5)
  })

  it('cookie осталась, а сессии на сервере уже нет — 401 на чтение и на создание', async () => {
    db.session.deleteMany({ where: {} })

    expect((await call('GET', '/todos')).status).toBe(401)
    expect((await call('POST', '/todos', { title: 'Новая' })).status).toBe(401)
    expect(db.todo.count()).toBe(3)
  })

  it('PATCH ставит и снимает отметку, меняет заголовок; чужой id — 404', async () => {
    const id = db.todo.getAll()[0]?.id ?? ''

    expect(await (await call('PATCH', `/todos/${id}`, { done: true })).json()).toMatchObject({
      done: true,
    })
    expect(await (await call('PATCH', `/todos/${id}`, { done: false })).json()).toMatchObject({
      done: false,
    })
    expect(await (await call('PATCH', `/todos/${id}`, { title: 'Иначе' })).json()).toMatchObject({
      title: 'Иначе',
      done: false,
    })
    expect((await call('PATCH', '/todos/нет-такой', { done: true })).status).toBe(404)
  })

  it('DELETE удаляет — 204, повтор — 404', async () => {
    const id = db.todo.getAll()[0]?.id ?? ''

    expect((await call('DELETE', `/todos/${id}`)).status).toBe(204)
    expect((await call('DELETE', `/todos/${id}`)).status).toBe(404)
    expect(db.todo.count()).toBe(2)
  })
})

describe('пользователи', () => {
  it('GET /users/:id — профиль без пароля; нет такого — 404', async () => {
    const me = db.user.findFirst({ where: { email: { equals: 'me@example.com' } } })

    const profile = (await (await call('GET', `/users/${me?.id}`)).json()) as Record<
      string,
      unknown
    >

    expect(profile).toMatchObject({ id: me?.id, email: 'me@example.com', name: 'Я' })
    expect(profile).not.toHaveProperty('password')
    expect((await call('GET', '/users/нет-такого')).status).toBe(404)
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
      ['GET', '/todos'],
      ['POST', '/auth/login'],
    ] as const) {
      expect((await call(method, path, method === 'POST' ? {} : undefined)).status).toBe(500)
    }
  })

  it('empty — пустая база, populated — пользователи и задачи без сессии', () => {
    setScenario('empty')
    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([0, 0, 0])
    expect([db.project.count(), db.map.count()]).toEqual([0, 0])

    setScenario('populated')
    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([6, 0, 5])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).not.toContain('app_session')
  })

  it('authenticated — один пользователь с сессией, cookie сессии в документе', () => {
    setScenario('authenticated')

    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([1, 1, 3])
    expect([db.project.count(), db.map.count()]).toEqual([2, 4])
    expect(document.cookie).toContain('app_session=session-bootstrap')
  })
})
