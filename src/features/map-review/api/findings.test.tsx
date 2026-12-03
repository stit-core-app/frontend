import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  type Finding,
  type MapFindings,
  mapFindingsQueryKey,
  mapFindingsQueryOptions,
} from '@/entities/finding'
import { projectQueryOptions } from '@/entities/project'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { answer, useMapFindings } from './findings'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
const url = () => `/api/projects/${clinicId()}/maps/zapis-k-vrachu/findings/answer`
const problem = (status: number, code: string, detail?: string) =>
  HttpResponse.json({ status, code, ...(detail !== undefined && { detail }) }, { status })

async function setup() {
  const client = createTestQueryClient()
  await client.fetchQuery(projectQueryOptions('clinic'))
  await client.fetchQuery(xpmMapQueryOptions('clinic', 'zapis-k-vrachu'))
  const data = await client.fetchQuery(mapFindingsQueryOptions('clinic', 'zapis-k-vrachu'))
  const list = () =>
    client.getQueryData<MapFindings>(mapFindingsQueryKey('clinic', 'zapis-k-vrachu'))
  const find = (code: string): Finding => {
    const found = data.findings.find((item) => item.code === code)
    if (!found) throw new Error(`нет ${code}`)
    return found
  }
  return { client, list, find }
}

describe('answer', () => {
  it('ответ записан — находка в списке с ответом, число без ответа меньше', async () => {
    const { client, list, find } = await setup()

    expect(await answer(client, 'clinic', 'zapis-k-vrachu', find('XPM-W12'), 'править', '')).toBe(
      null,
    )
    expect(list()?.findings.find(({ code }) => code === 'XPM-W12')?.state).toBe('править')
    expect(list()?.open).toBe(3)
  })

  it('карту загрузили из файлов — кабинет берёт её заново и повторяет ответ один раз', async () => {
    const { client, list, find } = await setup()
    let maps = 0
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname.endsWith('/maps/zapis-k-vrachu')) maps += 1
    })
    server.use(http.post(url(), () => problem(409, 'EXCHANGE_MAP_VIEW_STALE'), { once: true }))

    const result = await answer(client, 'clinic', 'zapis-k-vrachu', find('XPM-W12'), 'править', '')
    server.events.removeAllListeners('request:start')

    expect(result).toBeNull()
    expect(maps).toBe(1)
    expect(list()?.open).toBe(3)
  })

  it('находки уже нет — без сообщения, список заново', async () => {
    const { client, find } = await setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    server.use(http.post(url(), () => problem(404, 'FINDING_NOT_FOUND'), { once: true }))

    expect(await answer(client, 'clinic', 'zapis-k-vrachu', find('XPM-W12'), 'править', '')).toBe(
      null,
    )
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: mapFindingsQueryKey('clinic', 'zapis-k-vrachu'),
    })
  })

  it('отказ — причина словами сервера; без ответа сервера — без причины', async () => {
    const { client, list, find } = await setup()
    server.use(
      http.post(url(), () => problem(409, 'EXCHANGE_NO_SIGNATURE', 'Нет подписи.'), { once: true }),
    )

    expect(
      await answer(client, 'clinic', 'zapis-k-vrachu', find('XPM-W12'), 'править', ''),
    ).toEqual({ detail: 'Нет подписи.' })
    expect(list()?.open).toBe(4)

    server.use(http.post(url(), () => HttpResponse.error(), { once: true }))
    expect(
      await answer(client, 'clinic', 'zapis-k-vrachu', find('XPM-W12'), 'править', ''),
    ).toEqual({ detail: undefined })
  })
})

describe('useMapFindings', () => {
  it('находки карты; версия карты сменилась — перечитываются', async () => {
    const client = createTestQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result, rerender } = renderHook(
      ({ version }) => useMapFindings('clinic', 'zapis-k-vrachu', version),
      { wrapper, initialProps: { version: 3 } },
    )
    await waitFor(() => expect(result.current.data?.open).toBe(4))
    const invalidate = vi.spyOn(client, 'invalidateQueries')

    rerender({ version: 3 })
    expect(invalidate).not.toHaveBeenCalled()

    rerender({ version: 4 })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: mapFindingsQueryKey('clinic', 'zapis-k-vrachu'),
    })
  })
})
