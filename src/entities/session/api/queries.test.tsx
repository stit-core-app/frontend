import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'
import { sessionQueryKey, sessionQueryOptions, useLogoutMutation } from './queries'

setupMockApi('authenticated')

describe('sessionQueryOptions', () => {
  it('вошедший — сессия по контракту SessionSchema', async () => {
    const session = await createTestQueryClient().fetchQuery(sessionQueryOptions)

    expect(session).toMatchObject({ email: 'me@example.com' })
  })

  it('401 — это «не вошёл»: null, а не ошибка', async () => {
    setScenario('populated')

    await expect(createTestQueryClient().fetchQuery(sessionQueryOptions)).resolves.toBeNull()
  })

  it.each([403, 500])('ответ %i — ошибка, а не «не вошёл»', async (status) => {
    server.use(http.get('/api/v1/session', () => HttpResponse.json(null, { status })))

    await expect(createTestQueryClient().fetchQuery(sessionQueryOptions)).rejects.toMatchObject({
      status,
    })
  })
})

describe('useLogoutMutation', () => {
  it('завершает сессию на сервере, обнуляет её в кеше и помечает остальные данные устаревшими', async () => {
    const queryClient = createTestQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    await queryClient.fetchQuery(sessionQueryOptions)
    queryClient.setQueryData(['todos'], [{ id: 'чужая-задача' }])
    const { result } = renderHook(() => useLogoutMutation(), { wrapper })

    act(() => result.current.mutate())

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.session.count()).toBe(0)
    expect(queryClient.getQueryData(sessionQueryKey)).toBeNull()
    expect(queryClient.getQueryState(['todos'])?.isInvalidated).toBe(true)
  })
})
