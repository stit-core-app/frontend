import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { ApiError, apiClient } from './client'

// Клиент проверяется на своих обработчиках: контракт запроса виден глазами сервера.
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  // biome-ignore lint/suspicious/noDocumentCookie: тест чистит cookie документа happy-dom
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
      // biome-ignore lint/suspicious/noDocumentCookie: cookie документа — вход клиента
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

    // biome-ignore lint/suspicious/noDocumentCookie: cookie документа — вход клиента
    document.cookie = 'csrf_token=t0ken'
    const read = capture('get', '/api/v1/items')
    await apiClient.get('/v1/items')
    expect(read.request?.headers.has('X-CSRF-Token')).toBe(false)
  })

  it.each([400, 401, 403, 404, 409, 422, 500, 503])(
    'ответ %i — ApiError с кодом и адресом',
    async (status) => {
      server.use(http.get('/api/v1/ping', () => HttpResponse.json({ message: 'no' }, { status })))

      const error = await apiClient.get('/v1/ping').catch((e: unknown) => e)

      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({
        name: 'ApiError',
        status,
        message: `API ${status}: /api/v1/ping`,
      })
    },
  )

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
