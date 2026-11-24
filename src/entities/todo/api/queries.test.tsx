import { QueryClientProvider, useQuery } from '@tanstack/react-query'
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
import {
  todosQueryKey,
  todosQueryOptions,
  useCreateTodoMutation,
  useDeleteTodoMutation,
  useToggleTodoMutation,
} from './queries'

setupMockApi('authenticated')

// Список и мутации живут вместе, как на странице: инвалидация перечитывает только запрос,
// у которого есть наблюдатель.
async function setup() {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(
    () => ({
      list: useQuery(todosQueryOptions),
      create: useCreateTodoMutation(),
      toggle: useToggleTodoMutation(),
      remove: useDeleteTodoMutation(),
    }),
    { wrapper },
  )
  await waitFor(() => expect(result.current.list.isSuccess).toBe(true))
  const todos = () => result.current.list.data ?? []
  return { queryClient, result, todos }
}

describe('todosQueryOptions', () => {
  it('грузит задачи вошедшего пользователя по контракту TodoSchema', async () => {
    const { todos } = await setup()

    expect(todos()).toHaveLength(3)
    expect(todos().map((t) => t.id)).toEqual(db.todo.getAll().map((t) => t.id))
  })

  it('ответ не по контракту — ошибка разбора, а не данные в кеше', async () => {
    const queryClient = createTestQueryClient()
    server.use(http.get('/api/v1/todos', () => HttpResponse.json([{ id: 1, title: '' }])))

    await expect(queryClient.fetchQuery(todosQueryOptions)).rejects.toThrow()
    expect(queryClient.getQueryData(todosQueryKey)).toBeUndefined()
  })
})

describe('useCreateTodoMutation', () => {
  it('показывает задачу сразу, а после ответа заменяет её записью сервера', async () => {
    const { result, todos } = await setup()
    // Сервер ждёт отмашки: пока ответа нет, в списке видна только оптимистичная запись.
    const reply = Promise.withResolvers<void>()
    server.use(http.post('/api/v1/todos', () => reply.promise.then(() => undefined)))

    act(() => result.current.create.mutate({ title: 'Купить молоко' }))

    await waitFor(() => expect(todos()).toHaveLength(4))
    expect(todos()[0]).toMatchObject({ title: 'Купить молоко', done: false })
    expect(todos()[0]?.id).toMatch(/^optimistic-/)
    expect(db.todo.count()).toBe(3)

    // Ответ пришёл — инвалидация: список перечитан, выдуманного id в нём нет, есть запись сервера.
    reply.resolve()
    await waitFor(() => expect(todos().some((t) => t.id.startsWith('optimistic-'))).toBe(false))
    const created = db.todo.findFirst({ where: { title: { equals: 'Купить молоко' } } })
    expect(todos().map((t) => t.id)).toContain(created?.id)
    expect(todos()).toHaveLength(4)
  })

  it('при ошибке сервера возвращает список к прежнему виду', async () => {
    const { queryClient, result, todos } = await setup()
    const before = todos()
    server.use(http.post('/api/v1/todos', () => HttpResponse.json(null, { status: 500 })))

    act(() => result.current.create.mutate({ title: 'Не сохранится' }))

    await waitFor(() => expect(result.current.create.isError).toBe(true))
    await waitFor(() => expect(queryClient.isFetching({ queryKey: todosQueryKey })).toBe(0))
    expect(todos()).toEqual(before)
    expect(db.todo.count()).toBe(3)
  })
})

describe('useToggleTodoMutation', () => {
  it('отмечает и снимает отметку: список перечитывается после ответа', async () => {
    const { result, todos } = await setup()
    const id = todos()[0]?.id ?? ''

    act(() => result.current.toggle.mutate({ id, done: true }))
    await waitFor(() => expect(todos().find((t) => t.id === id)?.done).toBe(true))

    act(() => result.current.toggle.mutate({ id, done: false }))
    await waitFor(() => expect(todos().find((t) => t.id === id)?.done).toBe(false))
  })
})

describe('useDeleteTodoMutation', () => {
  it('удаляет задачу на сервере и из списка', async () => {
    const { result, todos } = await setup()
    const id = todos()[0]?.id ?? ''

    act(() => result.current.remove.mutate(id))

    await waitFor(() => expect(todos().some((t) => t.id === id)).toBe(false))
    expect(db.todo.findFirst({ where: { id: { equals: id } } })).toBeNull()
    expect(todos()).toHaveLength(2)
  })
})
