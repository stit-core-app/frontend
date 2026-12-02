import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { mapFileQueryOptions, mapFilesQueryKey, mapFilesQueryOptions } from './queries'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''

describe('mapFilesQueryOptions', () => {
  it('дерево папки карты по id проекта у API; кеш — под ключом проекта и карты', async () => {
    const queryClient = createTestQueryClient()

    const data = await queryClient.fetchQuery(mapFilesQueryOptions(clinicId(), 'zapis-k-vrachu'))

    expect(data.map).toBe('zapis-k-vrachu')
    expect(data.groups.map(({ id }) => id)).toEqual(['map', 'prep'])
    expect(data.groups[0]?.files[0]).toMatchObject({
      name: 'map.yaml',
      path: 'docs/xpm/zapis-k-vrachu/map.yaml',
      exists: true,
    })
    expect(queryClient.getQueryData(mapFilesQueryKey(clinicId(), 'zapis-k-vrachu'))).toBe(data)
  })

  it('ответ не по контракту — ошибка разбора, а не дерево', async () => {
    server.use(
      http.get('/api/projects/:id/maps/:map/files', () =>
        HttpResponse.json({ data: { map: 'x', name: 'x', sync: 'ok' } }),
      ),
    )
    await expect(
      createTestQueryClient().fetchQuery(mapFilesQueryOptions(clinicId(), 'zapis-k-vrachu')),
    ).rejects.toThrow()
  })
})

describe('mapFileQueryOptions', () => {
  it('файл текстом; имя файла и карты уходят в адрес закодированными', async () => {
    const paths: string[] = []
    server.events.on('request:start', ({ request }) => {
      paths.push(new URL(request.url).pathname)
    })

    const data = await createTestQueryClient().fetchQuery(
      mapFileQueryOptions(clinicId(), 'zapis-k-vrachu', 'map.md'),
    )
    await expect(
      createTestQueryClient().fetchQuery(mapFileQueryOptions(clinicId(), 'a/b', '../x')),
    ).rejects.toMatchObject({ status: 404 })
    server.events.removeAllListeners('request:start')

    expect(data).toMatchObject({ name: 'map.md', state: 'unchecked' })
    expect(data.text).toMatch(/^# Запись к врачу\n/)
    expect(paths).toEqual([
      `/api/projects/${clinicId()}/maps/zapis-k-vrachu/files/map.md`,
      `/api/projects/${clinicId()}/maps/a%2Fb/files/..%2Fx`,
    ])
  })
})
