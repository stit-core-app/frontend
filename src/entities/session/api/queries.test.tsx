import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { invariant } from '@/shared/lib'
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

const pick = ({
  refresh,
  userId,
  createdAt,
}: {
  refresh: string
  userId: string
  createdAt: string
}) => ({
  refresh,
  userId,
  createdAt,
})

setupMockApi('populated')

describe('sessionQueryOptions', () => {
  it('вошедший — учётная запись из users/me: id, почта и имя', async () => {
    const session = await createTestQueryClient().fetchQuery(sessionQueryOptions)

    expect(session).toEqual({ id: db.user.getAll()[0]?.id, email: 'me@example.com', name: 'Я' })
  })

  it('доступ истёк, вход жив — кабинет обновляет вход сам, человек остаётся вошедшим', async () => {
    // Доступ в cookie больше не входит, а обновление в другой cookie — входит.
    const [session] = db.session.getAll()
    invariant(session, 'вход сценария populated')
    db.session.deleteMany({ where: {} })
    db.session.create({ ...pick(session), access: 'drugoj' })

    await expect(createTestQueryClient().fetchQuery(sessionQueryOptions)).resolves.toMatchObject({
      email: 'me@example.com',
    })
  })

  it('401 и после обновления — это «не вошёл»: null, а не ошибка', async () => {
    setScenario('populated', { signedIn: false })

    await expect(createTestQueryClient().fetchQuery(sessionQueryOptions)).resolves.toBeNull()
  })

  it.each([403, 500])('ответ %i — ошибка, а не «не вошёл»', async (status) => {
    server.use(http.get('/api/users/me', () => HttpResponse.json(null, { status })))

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
    queryClient.setQueryData(['project', 'clinic'], { name: 'Сеть клиник' })
    const { result } = renderHook(() => useLogoutMutation(), { wrapper })

    act(() => result.current.mutate())

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(db.session.count()).toBe(0)
    expect(queryClient.getQueryData(sessionQueryKey)).toBeNull()
    expect(queryClient.getQueryState(['project', 'clinic'])?.isInvalidated).toBe(true)
  })
})
