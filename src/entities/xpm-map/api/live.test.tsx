import { focusManager, onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { useMapLive, useMapRefreshing, useMapShownAt } from './live'
import { xpmMapQueryOptions } from './queries'

setupMockApi('populated')

const API = '/api/projects/:id/maps/zapis-k-vrachu'
const KEY = xpmMapQueryOptions('clinic', 'zapis-k-vrachu').queryKey

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
  focusManager.setFocused(undefined)
})

async function setup(hold = false) {
  const client = createTestQueryClient()
  await client.fetchQuery(xpmMapQueryOptions('clinic', 'zapis-k-vrachu'))
  let asked = 0
  server.use(
    http.get(API, () => {
      asked += 1
    }),
  )
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const view = renderHook(
    ({ held }: { held: boolean }) => ({
      ...useMapLive('clinic', 'zapis-k-vrachu', held),
      shownAt: useMapShownAt('clinic', 'zapis-k-vrachu'),
      refreshing: useMapRefreshing('clinic', 'zapis-k-vrachu'),
    }),
    { wrapper, initialProps: { held: hold } },
  )
  return { ...view, client, asked: () => asked, version: () => client.getQueryData(KEY)?.version }
}

// Время опроса — с запасом в 100 мс: часы теста идут и сами, вслед за настоящими.
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('опрос карты', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  it('раз в пять секунд берёт карту заново: версия агента встаёт сама', async () => {
    const { asked, version } = await setup()
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { version: 9 } })

    await wait(4_900)
    expect(asked()).toBe(0)
    await wait(200)
    await waitFor(() => expect(version()).toBe(9))
    expect(asked()).toBe(1)
  })

  it('незаписанная правка держит опрос: карта под ней не меняется', async () => {
    const { asked, rerender } = await setup(true)

    await wait(10_100)
    expect(asked()).toBe(0)

    rerender({ held: false })
    await wait(5_100)
    await waitFor(() => expect(asked()).toBe(1))
  })

  it('пока правка в пути, опрос ждёт её', async () => {
    const { client, asked } = await setup()
    const write = Promise.withResolvers<void>()
    void client
      .getMutationCache()
      .build(client, { mutationFn: () => write.promise })
      .execute(undefined)

    await wait(5_100)
    expect(asked()).toBe(0)

    write.resolve()
    await wait(5_100)
    await waitFor(() => expect(asked()).toBe(1))
  })

  it('карту ещё берут — опрос не перебивает её и не спрашивает второй раз', async () => {
    const { result, asked } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.get(API, () => reply.promise.then(() => undefined), { once: true }))
    act(() => result.current.retry())

    // Первый запрос держит ответ, счётчик видит его, когда ответ пришёл: второй запрос счётчик увидел бы сразу.
    await wait(5_100)
    expect(asked()).toBe(0)
    reply.resolve()
    await waitFor(() => expect(asked()).toBe(1))
  })

  it('вкладка не на виду — карту не спрашивает', async () => {
    const { asked } = await setup()
    act(() => focusManager.setFocused(false))

    await wait(10_100)
    expect(asked()).toBe(0)
  })
})

describe('связь', () => {
  it('браузер без сети — без связи; сеть вернулась — снова на связи', async () => {
    const { result } = await setup()
    expect(result.current).toMatchObject({ offline: false, stale: false, refreshing: false })

    act(() => onlineManager.setOnline(false))
    expect(result.current).toMatchObject({ offline: true, stale: false })

    act(() => onlineManager.setOnline(true))
    expect(result.current.offline).toBe(false)
  })

  it('сервер не ответил — без связи; ответил ошибкой — карта отстаёт; ответил — снова живая', async () => {
    const { result, client } = await setup()
    const shown = result.current.shownAt

    server.use(http.get(API, () => HttpResponse.error(), { once: true }))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current).toMatchObject({ offline: true, stale: false }))
    expect(result.current.shownAt).toEqual(shown)

    server.use(http.get(API, () => new HttpResponse(null, { status: 500 }), { once: true }))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current).toMatchObject({ offline: false, stale: true }))
    expect(result.current.shownAt).toEqual(shown)

    act(() => result.current.retry())
    await waitFor(() => expect(result.current).toMatchObject({ offline: false, stale: false }))
    expect(result.current.shownAt).toEqual(new Date(client.getQueryState(KEY)?.dataUpdatedAt ?? 0))
    expect(result.current.shownAt.getTime()).toBeGreaterThan(shown.getTime())
  })

  it('карту берут дольше мгновения — «обновляется», а не сразу', async () => {
    const { result, client } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.get(API, () => reply.promise.then(() => undefined), { once: true }))

    act(() => result.current.retry())
    expect(client.getQueryState(KEY)?.fetchStatus).toBe('fetching')
    // Хук уже видит, что карту берут: «обновляется» ещё нет — оно ждёт, пока ответ не затянется.
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect(result.current.refreshing).toBe(false)
    await waitFor(() => expect(result.current.refreshing).toBe(true), { timeout: 2_000 })

    reply.resolve()
    await waitFor(() => expect(result.current.refreshing).toBe(false))
  })
})
