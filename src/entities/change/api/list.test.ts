import { createTestQueryClient, server, setupMockApi } from '@/shared/lib/testing'
import { mapChangesQueryOptions } from './list'

setupMockApi('populated')

describe('mapChangesQueryOptions', () => {
  it('без отбора — весь журнал карты под ключом «all», с отбором — правки этих статусов под их ключом', async () => {
    const queryClient = createTestQueryClient()
    const asked: string[] = []
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url)
      if (url.pathname.endsWith('/changes')) asked.push(url.search)
    })

    const all = await queryClient.fetchQuery(mapChangesQueryOptions('clinic', 'zapis-k-vrachu'))
    const collisions = await queryClient.fetchQuery(
      mapChangesQueryOptions('clinic', 'zapis-k-vrachu', ['столкновение']),
    )
    server.events.removeAllListeners('request:start')

    expect(all.counts).toMatchObject({ pending: 2, assumed: 2, matched: 2 })
    expect(all.changes.map(({ state }) => state)).toEqual(['допущение', 'допущение'])
    expect(collisions.changes).toEqual([])
    expect(asked).toEqual(['?size=100', `?state=${encodeURIComponent('столкновение')}&size=100`])
    expect(
      queryClient.getQueryData(['xpm-map', 'clinic', 'zapis-k-vrachu', 'changes', 'all']),
    ).toBe(all)
    expect(
      queryClient.getQueryData(['xpm-map', 'clinic', 'zapis-k-vrachu', 'changes', 'столкновение']),
    ).toBe(collisions)
  })
})
