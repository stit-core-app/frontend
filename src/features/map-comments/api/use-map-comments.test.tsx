import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { mapCommentsQueryKey } from '@/entities/comment'
import { createTestQueryClient, setupMockApi } from '@/shared/lib/testing'
import { useMapComments } from './use-map-comments'

setupMockApi('populated')

function setup(changedAt?: string | null) {
  const client = createTestQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result, rerender } = renderHook(
    ({ at }) => useMapComments('clinic', 'zapis-k-vrachu', at),
    { wrapper, initialProps: { at: changedAt } },
  )
  return { client, result, rerender }
}

describe('useMapComments', () => {
  it('ветки открытой карты — опросом раз в 5 с', async () => {
    const { result, client } = setup()

    await waitFor(() => expect(result.current.data?.counts.open).toBe(3))
    const query = client
      .getQueryCache()
      .find({ queryKey: mapCommentsQueryKey('clinic', 'zapis-k-vrachu') })
    expect(query?.observers[0]?.options.refetchInterval).toBe(5000)
  })

  it('время изменения веток из ответа карты сменилось — ветки перечитываются сразу', async () => {
    const { result, client, rerender } = setup('2026-12-02T13:00:00+03:00')
    await waitFor(() => expect(result.current.data).toBeDefined())
    const invalidate = vi.spyOn(client, 'invalidateQueries')

    rerender({ at: '2026-12-02T13:00:00+03:00' })
    expect(invalidate).not.toHaveBeenCalled()

    rerender({ at: '2026-12-03T05:00:00Z' })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: mapCommentsQueryKey('clinic', 'zapis-k-vrachu'),
    })
  })
})
