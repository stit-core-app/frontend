import {
  createTestQueryClient,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { projectQueryOptions } from './queries'

setupMockApi('authenticated')

const load = (slug: string) => createTestQueryClient().fetchQuery(projectQueryOptions(slug))

describe('projectQueryOptions', () => {
  it('отдаёт проект с картами по контракту ProjectSchema', async () => {
    await expect(load('klinika')).resolves.toEqual({
      slug: 'klinika',
      name: 'Клиника',
      maps: [
        {
          slug: 'dozvon-v-kliniku',
          name: 'Дозвон в клинику',
          status: 'draft',
          readOnly: false,
        },
        {
          slug: 'zabor-biomateriala',
          name: 'Забор биоматериала',
          status: 'stable',
          readOnly: false,
        },
        { slug: 'zapis-k-vrachu', name: 'Запись к врачу', status: 'draft', readOnly: false },
      ],
    })
  })

  it('404 — проекта нет: null, а не ошибка', async () => {
    await expect(load('net-takogo')).resolves.toBeNull()
  })

  it.each([401, 500])('ответ %i — ошибка, а не «проекта нет»', async (status) => {
    server.use(http.get('/api/v1/projects/:project', () => HttpResponse.json(null, { status })))

    await expect(load('klinika')).rejects.toMatchObject({ status })
  })

  it('ответ не по контракту — ошибка разбора', async () => {
    server.use(http.get('/api/v1/projects/:project', () => HttpResponse.json({ slug: 'klinika' })))

    await expect(load('klinika')).rejects.toThrow()
  })

  it('адрес проекта уходит одним сегментом пути', async () => {
    let path = ''
    server.use(
      http.get('/api/v1/projects/:project', ({ request }) => {
        path = new URL(request.url).pathname
        return new HttpResponse(null, { status: 404 })
      }),
    )

    await load('a/b')

    expect(path).toBe('/api/v1/projects/a%2Fb')
  })

  it('у каждого проекта свой ключ кеша', () => {
    expect(projectQueryOptions('klinika').queryKey).not.toEqual(
      projectQueryOptions('stit-core').queryKey,
    )
  })
})
