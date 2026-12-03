import {
  createTestQueryClient,
  db,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { commentApi, commentsPath, mapCommentsQueryKey, mapCommentsQueryOptions } from './requests'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
const LOADED = '2026-11-29T10:00:00Z'

describe('mapCommentsQueryOptions', () => {
  it('ветки карты по id проекта этой базы — под ключом адреса кабинета', async () => {
    const client = createTestQueryClient()

    const data = await client.fetchQuery(mapCommentsQueryOptions('clinic', 'zapis-k-vrachu'))

    expect(data.map).toBe('zapis-k-vrachu')
    expect(data.counts).toEqual({ open: 3, resolved: 1 })
    expect(data.threads.map(({ id }) => id)).toEqual([1, 2, 4, 3])
    expect(client.getQueryData(mapCommentsQueryKey('clinic', 'zapis-k-vrachu'))).toBe(data)
  })

  it('проекта нет — 404 без запроса веток', async () => {
    const client = createTestQueryClient()
    await expect(commentsPath(client, 'nobody', 'zapis-k-vrachu')).rejects.toMatchObject({
      status: 404,
    })
  })
})

describe('commentApi', () => {
  const path = () => `/projects/${clinicId()}/maps/zapis-k-vrachu/comments`

  it('новая ветка уходит с адресом, полем, отметкой загрузки и ключом запроса', async () => {
    let body: unknown
    server.use(
      http.post(`/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({
          data: {
            id: 9,
            ref: 'xpm:point:zapis-k-vrachu/2',
            field: 'name',
            state: 'открыт',
            posts: [{ by: 'Я', at: '2026-12-03T05:00:00Z', text: 'Почему так?' }],
            replies: 0,
            element_removed: false,
          },
        })
      }),
    )
    const request = '6f1c2b8e-2a3d-4e5f-8a9b-0c1d2e3f4a5b'

    const thread = await commentApi.post(
      path(),
      { ref: 'xpm:point:zapis-k-vrachu/2', field: 'name', text: 'Почему так?' },
      LOADED,
      request,
    )

    expect(thread.id).toBe(9)
    expect(body).toEqual({
      ref: 'xpm:point:zapis-k-vrachu/2',
      field: 'name',
      text: 'Почему так?',
      seen_load: LOADED,
      request_id: request,
    })
  })

  it('ветка обо всём элементе — без поля; ответ, решение и возврат приходят веткой', async () => {
    const made = await commentApi.post(
      path(),
      { ref: 'xpm:point:zapis-k-vrachu/2', text: 'Вопрос' },
      LOADED,
      crypto.randomUUID(),
    )
    expect(made).not.toHaveProperty('field')

    const replied = await commentApi.reply(path(), made.id, 'Ответ', LOADED, crypto.randomUUID())
    expect(replied.posts.map(({ text }) => text)).toEqual(['Вопрос', 'Ответ'])
    expect(replied.replies).toBe(1)

    const resolved = await commentApi.state(path(), made.id, 'решён', LOADED)
    expect(resolved).toMatchObject({ state: 'решён', resolved: { by: 'Я' } })

    await expect(commentApi.remove(path(), made.id, LOADED)).resolves.toBeUndefined()
    const back = await commentApi.restore(path(), made.id, LOADED)
    expect(back).toMatchObject({ id: made.id, state: 'решён' })
  })

  it('удаление без отметки загрузки — без параметра в адресе', async () => {
    let url = ''
    server.use(
      http.delete(`/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments/2`, ({ request }) => {
        url = request.url
        return new HttpResponse(null, { status: 204 })
      }),
    )
    await commentApi.remove(path(), 2, null)
    expect(new URL(url).search).toBe('')
    await commentApi.remove(path(), 2, LOADED)
    expect(new URL(url).searchParams.get('seen_load')).toBe(LOADED)
  })
})
