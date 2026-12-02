import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { ApiError, apiClient } from './client'

// Клиент проверяется на своих обработчиках: контракт запроса виден глазами сервера.
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  document.cookie = 'csrf_token=; Max-Age=0'
})
afterAll(() => server.close())

function capture(method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) {
  const seen: { request?: Request; body?: string } = {}
  server.use(
    http[method](path, async ({ request }) => {
      seen.request = request.clone()
      seen.body = await request.text()
      return HttpResponse.json({ ok: true })
    }),
  )
  return seen
}

describe('apiClient', () => {
  it('GET идёт на API_BASE_URL + путь с cookie сессии и возвращает разобранный JSON', async () => {
    const seen = capture('get', '/api/v1/ping')

    await expect(apiClient.get('/v1/ping')).resolves.toEqual({ ok: true })

    expect(new URL(seen.request?.url ?? '').pathname).toBe('/api/v1/ping')
    expect(seen.request?.credentials).toBe('include')
    expect(seen.request?.headers.get('Content-Type')).toBeNull()
    expect(seen.body).toBe('')
  })

  it('тело уходит JSON-ом с Content-Type: application/json', async () => {
    const seen = capture('post', '/api/v1/items')

    await apiClient.post('/v1/items', { body: { title: 'x', n: 1 } })

    expect(seen.request?.headers.get('Content-Type')).toBe('application/json')
    expect(JSON.parse(seen.body ?? '')).toEqual({ title: 'x', n: 1 })
  })

  it.each(['post', 'put', 'patch', 'delete'] as const)(
    '%s несёт CSRF-токен из cookie в заголовке X-CSRF-Token',
    async (method) => {
      document.cookie = 'csrf_token=t0ken'
      const seen = capture(method, '/api/v1/items')

      await apiClient[method]('/v1/items')

      expect(seen.request?.headers.get('X-CSRF-Token')).toBe('t0ken')
    },
  )

  it('GET не несёт CSRF-токен, мутация без cookie — тоже', async () => {
    const withoutCookie = capture('post', '/api/v1/items')
    await apiClient.post('/v1/items')
    expect(withoutCookie.request?.headers.has('X-CSRF-Token')).toBe(false)
    document.cookie = 'csrf_token=t0ken'
    const read = capture('get', '/api/v1/items')
    await apiClient.get('/v1/items')
    expect(read.request?.headers.has('X-CSRF-Token')).toBe(false)
  })

  it.each([400, 401, 403, 404, 409, 422, 500, 503])(
    'ответ %i — ApiError с кодом и адресом',
    async (status) => {
      server.use(
        http.get('/api/v1/ping', () => HttpResponse.json({ message: 'no' }, { status })),
        // 401 клиент сначала пробует снять обновлением входа — оно не выходит.
        http.post('/api/auth/refresh', () => new HttpResponse(null, { status: 401 })),
      )

      const error = await apiClient.get('/v1/ping').catch((e: unknown) => e)

      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({
        name: 'ApiError',
        status,
        message: `API ${status}: /api/v1/ping`,
      })
    },
  )

  it('код и причина отказа — из полей code и detail тела ошибки; тела нет или оно не JSON — их нет', async () => {
    const fail = (body: () => Response) => {
      server.use(http.post('/api/v1/items', body))
      return apiClient.post('/v1/items').catch((e: unknown) => e)
    }
    const stale = { status: 409, code: 'EXCHANGE_STALE_VERSION', detail: 'Карту изменили.' }

    expect(await fail(() => HttpResponse.json(stale, { status: 409 }))).toMatchObject({
      status: 409,
      code: 'EXCHANGE_STALE_VERSION',
      detail: 'Карту изменили.',
    })
    expect(
      await fail(() => HttpResponse.json({ code: 'INTERNAL' }, { status: 500 })),
    ).toMatchObject({ status: 500, code: 'INTERNAL', detail: undefined })
    expect(await fail(() => HttpResponse.json({ message: 'no' }, { status: 422 }))).toMatchObject({
      status: 422,
      code: undefined,
      detail: undefined,
    })
    expect(await fail(() => new HttpResponse('сбой', { status: 500 }))).toMatchObject({
      status: 500,
      code: undefined,
      detail: undefined,
    })
  })

  it('204 — undefined, тело не разбирается', async () => {
    server.use(http.delete('/api/v1/items/1', () => new HttpResponse(null, { status: 204 })))

    await expect(apiClient.delete('/v1/items/1')).resolves.toBeUndefined()
  })

  it('отменённый сигнал обрывает запрос', async () => {
    capture('get', '/api/v1/ping')
    const controller = new AbortController()
    controller.abort()

    await expect(apiClient.get('/v1/ping', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})

describe('истёкший доступ', () => {
  // Ручка, которая пускает только после обновления входа; refresh отвечает кодом refreshStatus.
  function expiring(refreshStatus: number) {
    const seen = { refreshes: 0, calls: 0 }
    let fresh = false
    server.use(
      http.post('/api/auth/refresh', () => {
        seen.refreshes += 1
        fresh = refreshStatus === 204
        return new HttpResponse(null, { status: refreshStatus })
      }),
      http.get('/api/maps', () => {
        seen.calls += 1
        return fresh ? HttpResponse.json({ ok: true }) : new HttpResponse(null, { status: 401 })
      }),
    )
    return seen
  }

  it('401 — клиент обновляет вход и повторяет запрос один раз', async () => {
    const seen = expiring(204)

    await expect(apiClient.get('/maps')).resolves.toEqual({ ok: true })

    expect(seen).toEqual({ refreshes: 1, calls: 2 })
  })

  it('обновить вход не вышло — ошибка с исходным 401, без второго запроса', async () => {
    const seen = expiring(401)

    await expect(apiClient.get('/maps')).rejects.toMatchObject({ status: 401 })

    expect(seen).toEqual({ refreshes: 1, calls: 1 })
  })

  it('нет связи при обновлении — ошибка с исходным 401, без второго запроса', async () => {
    let calls = 0
    server.use(
      http.post('/api/auth/refresh', () => HttpResponse.error()),
      http.get('/api/maps', () => {
        calls += 1
        return new HttpResponse(null, { status: 401 })
      }),
    )

    await expect(apiClient.get('/maps')).rejects.toMatchObject({ status: 401 })
    expect(calls).toBe(1)
  })

  it('запросы, получившие 401 разом, ждут одного обновления', async () => {
    const seen = expiring(204)

    await Promise.all([apiClient.get('/maps'), apiClient.get('/maps'), apiClient.get('/maps')])

    expect(seen).toEqual({ refreshes: 1, calls: 6 })
  })

  it('следующий 401 после обновления — снова одно обновление', async () => {
    const seen = expiring(204)
    await apiClient.get('/maps')
    server.use(http.get('/api/maps', () => new HttpResponse(null, { status: 401 }), { once: true }))

    await expect(apiClient.get('/maps')).resolves.toEqual({ ok: true })

    expect(seen.refreshes).toBe(2)
  })

  it.each(['/auth/login', '/auth/refresh', '/auth/logout'])(
    '401 ручки входа %s — ответ, а не повод обновлять вход',
    async (path) => {
      let refreshes = 0
      server.use(
        http.post(`/api${path}`, () => {
          if (path === '/auth/refresh') refreshes += 1
          return new HttpResponse(null, { status: 401 })
        }),
        http.post('/api/auth/refresh', () => {
          refreshes += 1
          return new HttpResponse(null, { status: 204 })
        }),
      )

      await expect(apiClient.post(path)).rejects.toMatchObject({ status: 401 })

      expect(refreshes).toBe(path === '/auth/refresh' ? 1 : 0)
    },
  )

  it.each([403, 500])('ответ %i — без обновления входа', async (status) => {
    const seen = { refreshes: 0 }
    server.use(
      http.post('/api/auth/refresh', () => {
        seen.refreshes += 1
        return new HttpResponse(null, { status: 204 })
      }),
      http.get('/api/maps', () => new HttpResponse(null, { status })),
    )

    await expect(apiClient.get('/maps')).rejects.toMatchObject({ status })

    expect(seen.refreshes).toBe(0)
  })
})
