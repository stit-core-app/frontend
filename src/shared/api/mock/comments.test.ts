import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const LOAD = '2026-11-29T10:00:00Z'
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const mapPath = (map = 'zapis-k-vrachu', org = 'clinic') => `/api/projects/${idOf(org)}/maps/${map}`
const COMMENTS = (map?: string) => `${mapPath(map)}/comments`

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })

const ThreadSchema = z.looseObject({
  id: z.number(),
  ref: z.string(),
  state: z.string(),
  posts: z.array(z.object({ by: z.string(), at: z.string(), text: z.string() })),
  replies: z.number(),
  element_removed: z.boolean(),
  resolved: z.object({ by: z.string(), at: z.string() }).optional(),
  field: z.string().optional(),
})
const ListSchema = z.object({
  data: z.object({
    map: z.string(),
    counts: z.object({ open: z.number(), resolved: z.number() }),
    threads: z.array(ThreadSchema),
  }),
})
const OneSchema = z.object({ data: ThreadSchema })
const CodeSchema = z.object({ code: z.string() })

const list = async (query = '') =>
  ListSchema.parse(await (await send('GET', `${COMMENTS()}${query}`)).json()).data
const one = async (response: Response) => OneSchema.parse(await response.json()).data
const code = async (response: Response) => CodeSchema.parse(await response.json()).code

const post = (body: Record<string, unknown>, map?: string) =>
  send('POST', COMMENTS(map), {
    ref: 'xpm:point:zapis-k-vrachu/2',
    text: 'Вопрос',
    seen_load: LOAD,
    request_id: crypto.randomUUID(),
    ...body,
  })

describe('ветки комментариев карты в моке', () => {
  it('список: сначала открытые, потом решённые; числа по карте; ветка удалённого элемента отмечена', async () => {
    const data = await list()

    expect(data.counts).toEqual({ open: 3, resolved: 1 })
    expect(data.threads.map(({ id }) => id)).toEqual([1, 2, 4, 3])
    expect(data.threads.find(({ id }) => id === 4)?.element_removed).toBe(true)
    expect(data.threads.find(({ id }) => id === 1)).toMatchObject({ replies: 1, field: 'name' })
  })

  it('отбор по адресу и состоянию; числа — без отбора', async () => {
    const at = await list('?ref=xpm:point:zapis-k-vrachu/3')
    expect(at.threads.map(({ id }) => id)).toEqual([1])
    const done = await list(`?state=${encodeURIComponent('решён')}`)
    expect(done.threads.map(({ id }) => id)).toEqual([3])
    expect(done.counts).toEqual({ open: 3, resolved: 1 })
  })

  it('у карты без веток — пустой список, в getMap — ноль открытых и нет времени', async () => {
    const response = await send('GET', COMMENTS('dozvon-v-kliniku'))
    expect(ListSchema.parse(await response.json()).data.threads).toEqual([])
    const map: unknown = await (await send('GET', mapPath('dozvon-v-kliniku'))).json()
    expect(map).toMatchObject({ data: { comments: { open: 0, changed_at: null } } })
  })

  it('getMap несёт число открытых и время последнего изменения веток', async () => {
    const before: unknown = await (await send('GET', mapPath())).json()
    expect(before).toMatchObject({
      data: { comments: { open: 3, changed_at: '2026-12-02T13:00:00+03:00' } },
    })
    await post({})
    const after = z
      .object({
        data: z.object({ comments: z.object({ open: z.number(), changed_at: z.string() }) }),
      })
      .parse(await (await send('GET', mapPath())).json())
    expect(after.data.comments.open).toBe(4)
    expect(after.data.comments.changed_at).not.toBe('2026-12-02T13:00:00+03:00')
  })

  it('новая ветка: следующий номер, подпись входа, текст без пробелов по краям; повтор ключа — та же ветка', async () => {
    const request = crypto.randomUUID()
    const made = await one(
      await post({ text: '  Почему так?  ', field: 'name', request_id: request }),
    )

    expect(made).toMatchObject({
      id: 5,
      ref: 'xpm:point:zapis-k-vrachu/2',
      field: 'name',
      state: 'открыт',
      replies: 0,
      element_removed: false,
    })
    expect(made.posts).toEqual([
      { by: 'Я', at: expect.any(String) as unknown, text: 'Почему так?' },
    ])
    expect((await one(await post({ request_id: request }))).id).toBe(5)
    expect((await list()).counts.open).toBe(4)
  })

  it('ветка у карты целиком и у дорожки — можно; у элемента, которого нет, и у чужой карты — 422', async () => {
    expect((await post({ ref: 'xpm:map:zapis-k-vrachu' })).status).toBe(200)
    expect((await post({ ref: 'xpm:lane:zapis-k-vrachu/lab' })).status).toBe(200)
    for (const ref of [
      'xpm:point:zapis-k-vrachu/99',
      'xpm:point:zapis-k-vrachu',
      'xpm:point:dozvon-v-kliniku/2',
      'чужое',
    ]) {
      const response = await post({ ref })
      expect(response.status).toBe(422)
      expect(await code(response)).toBe('COMMENT_INVALID_POST')
    }
  })

  it('пустой текст и тело не по форме — 422', async () => {
    expect((await post({ text: '   ' })).status).toBe(422)
    expect((await send('POST', COMMENTS(), { ref: 'x' })).status).toBe(422)
    const raw = await fetch(COMMENTS(), { method: 'POST', credentials: 'include', body: 'не JSON' })
    expect(raw.status).toBe(422)
  })

  it('ответ дописывает запись; повтор ключа второй раз не пишет; пусто — 422; нет ветки — 404', async () => {
    const request = crypto.randomUUID()
    const reply = () =>
      send('POST', `${COMMENTS()}/2/posts`, { text: 'Ответ', seen_load: LOAD, request_id: request })
    expect((await one(await reply())).replies).toBe(1)
    expect((await one(await reply())).replies).toBe(1)

    const empty = await send('POST', `${COMMENTS()}/2/posts`, {
      text: ' ',
      seen_load: LOAD,
      request_id: crypto.randomUUID(),
    })
    expect(empty.status).toBe(422)
    const missing = await send('POST', `${COMMENTS()}/42/posts`, {
      text: 'Ответ',
      seen_load: LOAD,
      request_id: crypto.randomUUID(),
    })
    expect(missing.status).toBe(404)
    expect(await code(missing)).toBe('COMMENT_NOT_FOUND')
  })

  it('решить и открыть снова; уже в этом состоянии — 409; нет ветки — 404; тело не по форме — 422', async () => {
    const state = (n: number, value: string) =>
      send('POST', `${COMMENTS()}/${n}/state`, { state: value, seen_load: LOAD })

    const resolved = await one(await state(2, 'решён'))
    expect(resolved.resolved).toEqual({ by: 'Я', at: expect.any(String) as unknown })
    expect(await code(await state(2, 'решён'))).toBe('COMMENT_ALREADY_RESOLVED')
    const reopened = await one(await state(2, 'открыт'))
    expect(reopened).not.toHaveProperty('resolved')
    expect(await code(await state(2, 'открыт'))).toBe('COMMENT_NOT_RESOLVED')
    expect((await state(42, 'решён')).status).toBe(404)
    expect((await state(2, 'закрыт')).status).toBe(422)
  })

  it('удалённая уходит из списка, возврат — с тем же номером; номер удалённой снова не выдаётся', async () => {
    const removed = await send('DELETE', `${COMMENTS()}/4?seen_load=${LOAD}`)
    expect(removed.status).toBe(204)
    expect((await list()).threads.map(({ id }) => id)).toEqual([1, 2, 3])
    expect((await one(await post({}))).id).toBe(5)

    const back = await send('POST', `${COMMENTS()}/4/restore`, { seen_load: LOAD })
    expect((await one(back)).id).toBe(4)
    expect((await send('POST', `${COMMENTS()}/4/restore`, { seen_load: LOAD })).status).toBe(404)
    expect((await send('DELETE', `${COMMENTS()}/42?seen_load=${LOAD}`)).status).toBe(404)
    expect((await send('POST', `${COMMENTS()}/4/restore`, {})).status).toBe(422)
  })

  it('после загрузки карты из файлов удалённую не вернуть — 409', async () => {
    await send('DELETE', `${COMMENTS()}/4?seen_load=${LOAD}`)
    const map = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
    const later = '2026-12-03T10:00:00Z'
    db.map.update({ where: { id: { equals: map?.id ?? '' } }, data: { loadedAt: later } })

    const response = await send('POST', `${COMMENTS()}/4/restore`, { seen_load: later })
    expect(response.status).toBe(409)
    expect(await code(response)).toBe('COMMENT_RESTORE_UNAVAILABLE')
  })

  it('ворота записи: устаревший вид, карта только для чтения, архивный проект', async () => {
    expect(await code(await post({ seen_load: '2026-12-01T00:00:00Z' }))).toBe(
      'EXCHANGE_MAP_VIEW_STALE',
    )
    expect(await code(await send('DELETE', `${COMMENTS()}/1`))).toBe('EXCHANGE_MAP_VIEW_STALE')

    const stale = { seen_load: '2026-12-01T00:00:00Z' }
    const reply = { ...stale, text: 'Ответ', request_id: crypto.randomUUID() }
    expect(await code(await send('POST', `${COMMENTS()}/1/posts`, reply))).toBe(
      'EXCHANGE_MAP_VIEW_STALE',
    )
    const state = { ...stale, state: 'решён' }
    expect(await code(await send('POST', `${COMMENTS()}/1/state`, state))).toBe(
      'EXCHANGE_MAP_VIEW_STALE',
    )
    expect(await code(await send('POST', `${COMMENTS()}/1/restore`, stale))).toBe(
      'EXCHANGE_MAP_VIEW_STALE',
    )

    setScenario('read-only')
    expect(await code(await post({}))).toBe('EXCHANGE_MAP_READ_ONLY')
    expect((await list()).threads).toHaveLength(4)

    setScenario('archived-deleted')
    expect(await code(await post({}))).toBe('EXCHANGE_MAP_READ_ONLY')
  })

  it('без входа — 401; нет проекта или карты — 404', async () => {
    expect((await send('GET', COMMENTS('net-takoj'))).status).toBe(404)
    expect((await send('GET', '/api/projects/nobody/maps/zapis-k-vrachu/comments')).status).toBe(
      404,
    )
    setScenario('populated', { signedIn: false })
    expect((await send('GET', COMMENTS())).status).toBe(401)
  })
})
