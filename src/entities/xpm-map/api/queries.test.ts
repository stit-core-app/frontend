import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { xpmMapQueryKey, xpmMapQueryOptions } from './queries'

setupMockApi('authenticated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'klinika' } } })?.id

describe('xpmMapQueryOptions', () => {
  it('грузит карту проекта по id этой базы и держит её под ключом адреса кабинета', async () => {
    const queryClient = createTestQueryClient()

    const data = await queryClient.fetchQuery(xpmMapQueryOptions('klinika', 'zapis-k-vrachu'))

    expect(data).toMatchObject({ map: 'zapis-k-vrachu', version: 7, locked: [] })
    expect(data.content.map.name).toBe('Запись к врачу')
    expect(data.pending).toHaveLength(2)
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'zapis-k-vrachu'))).toBe(data)
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'drugaya'))).toBeUndefined()
  })

  it('проект в кеше — его не спрашивает второй раз', async () => {
    const queryClient = createTestQueryClient()
    let projects = 0
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname === '/api/projects') projects += 1
    })

    await queryClient.fetchQuery(xpmMapQueryOptions('klinika', 'zapis-k-vrachu'))
    await queryClient.fetchQuery({
      ...xpmMapQueryOptions('klinika', 'zapis-k-vrachu'),
      staleTime: 0,
    })
    server.events.removeAllListeners('request:start')

    expect(projects).toBe(1)
  })

  it('имя карты из адреса уходит закодированным: чужой путь оно не соберёт', async () => {
    const paths: string[] = []
    server.use(
      http.get('/api/projects/:id/maps/:map', ({ request }) => {
        paths.push(new URL(request.url).pathname)
        return new HttpResponse(null, { status: 404 })
      }),
    )

    await expect(
      createTestQueryClient().fetchQuery(xpmMapQueryOptions('klinika', '../session')),
    ).rejects.toMatchObject({ status: 404 })
    expect(paths).toEqual([`/api/projects/${clinicId()}/maps/..%2Fsession`])
  })

  it('проекта с таким адресом нет — 404, карту не спрашивает', async () => {
    let maps = 0
    server.use(
      http.get('/api/projects/:id/maps/:map', () => {
        maps += 1
      }),
    )

    await expect(
      createTestQueryClient().fetchQuery(xpmMapQueryOptions('net-takogo', 'karta')),
    ).rejects.toMatchObject({ status: 404 })
    expect(maps).toBe(0)
  })

  it('ответ не по схеме слоя — ошибка разбора, а не данные в кеше', async () => {
    const queryClient = createTestQueryClient()
    server.use(
      http.get('/api/projects/:id/maps/:map', () =>
        HttpResponse.json({ data: { map: 'karta', content: { xpm: 3 } } }),
      ),
    )

    await expect(queryClient.fetchQuery(xpmMapQueryOptions('klinika', 'karta'))).rejects.toThrow()
    expect(queryClient.getQueryData(xpmMapQueryKey('klinika', 'karta'))).toBeUndefined()
  })
})
