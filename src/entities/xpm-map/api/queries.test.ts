import {
  createTestQueryClient,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { xpmMapQueryKey, xpmMapQueryOptions } from './queries'

setupMockApi('authenticated')

describe('xpmMapQueryOptions', () => {
  it('грузит карту проекта и держит её под своим ключом', async () => {
    const queryClient = createTestQueryClient()

    const data = await queryClient.fetchQuery(xpmMapQueryOptions('klinika', 'zapis-k-vrachu'))

    expect(data.content.map.name).toBe('Запись к врачу')
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'zapis-k-vrachu'))).toBe(data)
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'drugaya'))).toBeUndefined()
  })

  it('имена из адреса уходят закодированными: чужой путь они не соберут', async () => {
    const paths: string[] = []
    server.use(
      http.get('/api/v1/*', ({ request }) => {
        paths.push(new URL(request.url).pathname)
        return new HttpResponse(null, { status: 404 })
      }),
    )

    await expect(
      createTestQueryClient().fetchQuery(xpmMapQueryOptions('a/b', '../session')),
    ).rejects.toMatchObject({ status: 404 })
    expect(paths).toEqual(['/api/v1/projects/a%2Fb/maps/..%2Fsession'])
  })

  it('ответ не по схеме слоя — ошибка разбора, а не данные в кеше', async () => {
    const queryClient = createTestQueryClient()
    server.use(
      http.get('/api/v1/projects/:project/maps/:map', () =>
        HttpResponse.json({ project: 'klinika', slug: 'karta', content: { xpm: 3 } }),
      ),
    )

    await expect(queryClient.fetchQuery(xpmMapQueryOptions('klinika', 'karta'))).rejects.toThrow()
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'karta'))).toBeUndefined()
  })
})
