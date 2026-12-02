import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createTestQueryClient, db, setupMockApi } from '@/shared/lib/testing'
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
  return { result, map: () => client.getQueryData(queryKey) }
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

it('карта изменилась без кабинета — правка уходит с карты, карта приходит с новой версией', async () => {
  const { result, map } = await setup()
  db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { version: 9 } })

  await act(async () => {
    await result.current.record({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
  })

  expect(result.current.failed).toEqual({ reason: 'stale', ref: 'xpm:point:zapis-k-vrachu/1' })
  await waitFor(() => expect(map()?.version).toBe(9))
  expect(map()?.content.nodes.find(({ id }) => id === '1')?.name).toBe('Хочу к врачу!')
})
