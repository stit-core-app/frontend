import { QueryClientProvider } from '@tanstack/react-query'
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
import { useMapChange } from './change'
import { xpmMapQueryOptions } from './queries'

setupMockApi('authenticated')

async function setup() {
  const client = createTestQueryClient()
  await client.fetchQuery(xpmMapQueryOptions('klinika', 'zapis-k-vrachu'))
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMapChange('klinika', 'zapis-k-vrachu'), { wrapper })
  const { queryKey } = xpmMapQueryOptions('klinika', 'zapis-k-vrachu')
  return { result, client, map: () => client.getQueryData(queryKey) }
}

it('новый узел на карте сразу, сервер выдаёт номер и версию, карта приходит заново с его узлом', async () => {
  const { result, map } = await setup()

  let pending: Promise<unknown> = Promise.resolve()
  act(() => {
    pending = result.current.record({
      action: 'add',
      target: { ref: 'xpm:point:zapis-k-vrachu' },
      value: { type: 'point', lane: 'admin', name: 'Звонок' },
    })
  })
  await waitFor(() =>
    expect(map()?.content.nodes.at(-1)).toMatchObject({ id: '18', name: 'Звонок' }),
  )
  let outcome: unknown
  await act(async () => {
    outcome = await pending
  })

  expect(outcome).toMatchObject({
    version: 8,
    items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'добавление' }],
  })
  await waitFor(() => expect(map()?.version).toBe(8))
  expect(map()?.content.nodes.at(-1)).toEqual({
    id: '18',
    type: 'point',
    lane: 'admin',
    name: 'Звонок',
  })
  const stored = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
  expect(stored?.version).toBe(8)
})

it('карту изменили без кабинета — кабинет берёт её заново и сам повторяет правку с новой версией', async () => {
  const { result, map } = await setup()
  db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { version: 9 } })

  await act(async () => {
    await result.current.record({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
  })

  await waitFor(() => expect(map()?.version).toBe(10))
  expect(map()?.content.nodes.find(({ id }) => id === '1')?.name).toBe('Надо к врачу')
  expect(result.current).toMatchObject({ failed: null, unwritten: false })
})

it('правка уходит с отметкой загрузки, которую видел кабинет; карту перезагрузили — повтор с новой отметкой', async () => {
  const { result } = await setup()
  const seen: unknown[] = []
  server.use(
    // Ручка только смотрит тело: ответ — дальше, у ручки мок-слоя.
    http.post('/api/projects/:id/maps/:map/changes', async ({ request }) => {
      seen.push(await request.clone().json())
    }),
  )
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { loadedAt: '2026-12-02T09:00:00Z' },
  })

  await act(async () => {
    await result.current.record({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
  })

  await waitFor(() => expect(seen).toHaveLength(2))
  expect(seen).toMatchObject([
    { seen_load: '2026-11-29T10:00:00Z', expected_version: 7 },
    { seen_load: '2026-12-02T09:00:00Z', expected_version: 7 },
  ])
  await waitFor(() => expect(result.current.unwritten).toBe(false))
  expect(result.current.failed).toBeNull()
})

it('отмена: своя последняя правка уходит назад, второй раз отменять нечего', async () => {
  const { result, map } = await setup()
  await act(async () => {
    await result.current.record({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
  })

  await act(async () => {
    await result.current.undo()
  })

  await waitFor(() => expect(map()?.version).toBe(9))
  expect(map()?.content.nodes.find(({ id }) => id === '1')?.name).toBe('Хочу к врачу!')
  await act(async () => {
    expect(await result.current.undo()).toBeNull()
  })
  expect(result.current.failed).toBeNull()
})

it('правку не записали — она на карте и после того, как карта пришла заново', async () => {
  const { result, map, client } = await setup()
  server.use(http.post('/api/projects/:id/maps/:map/changes', () => HttpResponse.error()))

  await act(async () => {
    await result.current.record({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
  })
  await act(async () => {
    await client.refetchQueries({
      queryKey: xpmMapQueryOptions('klinika', 'zapis-k-vrachu').queryKey,
    })
  })

  expect(result.current.unwritten).toBe(true)
  expect(map()?.content.nodes.find(({ id }) => id === '1')?.name).toBe('Надо к врачу')
})
