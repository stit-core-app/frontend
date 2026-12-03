import { HttpResponse, http, type PathParams } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import { COMMENT_SEEDS, type SeedThread } from '../seeds/comments'
import { contentOf, type MapRow, mapOf } from './maps'
import { notFound, problem, signedIn, unauthorized } from './session'

type Stored = SeedThread

interface MapThreads {
  threads: Stored[]
  // Удалённые ветки — до возврата; load — отметка загрузки карты из файлов при удалении: загрузка после неё возврат
  // закрывает.
  removed: Map<number, { thread: Stored; load: string | null }>
  // Номер удалённой ветки снова не выдаётся.
  next: number
  changedAt: string | null
  // Ключ запроса → номер ветки: повтор записи отвечает той же веткой.
  requests: Map<string, number>
}

const ContentSchema = z.looseObject({
  lanes: z.array(z.looseObject({ id: z.string() })),
  nodes: z.array(z.looseObject({ id: z.string(), type: z.string() })),
})
const ADDRESS = /^xpm:([a-z]+):([^/]+)(?:\/(.+))?$/

// Ветки карт — как у бэкенда: в базе мока, по картам; первое обращение к карте берёт ветки из её файла (семена).
export function commentStore(db: DB) {
  const maps = new Map<string, MapThreads>()
  const of = (row: MapRow): MapThreads => {
    const known = maps.get(row.id)
    if (known) return known
    const org = db.project.findFirst({ where: { id: { equals: row.projectId } } })?.org
    const seeds = COMMENT_SEEDS[`${org}/${row.map}`] ?? []
    const times = seeds.flatMap(({ posts, resolved }) => [
      ...posts,
      ...(resolved ? [resolved] : []),
    ])
    const latest = times.map(({ at }) => at).sort((a, b) => Date.parse(a) - Date.parse(b))
    const made: MapThreads = {
      threads: seeds.map((seed) => structuredClone(seed)),
      removed: new Map(),
      next: Math.max(0, ...seeds.map(({ id }) => id)) + 1,
      changedAt: latest.at(-1) ?? null,
      requests: new Map(),
    }
    maps.set(row.id, made)
    return made
  }
  return {
    of,
    // Поле comments ответа getMap: открытые ветки и время последнего изменения любой из них.
    summary: (row: MapRow) => {
      const { threads, changedAt } = of(row)
      return {
        open: threads.filter(({ state }) => state === 'открыт').length,
        changed_at: changedAt,
      }
    },
  }
}

export type CommentStore = ReturnType<typeof commentStore>

// Есть ли элемент в карте: узел своего вида, дорожка, карта целиком или её подготовка.
function hasElement(db: DB, row: MapRow, ref: string): boolean {
  const [, kind, map, id] = ADDRESS.exec(ref) ?? []
  if (map !== row.map) return false
  if (id === undefined) return kind === 'map' || kind === 'prep'
  const content = ContentSchema.parse(contentOf(db, row))
  if (kind === 'lane') return content.lanes.some((lane) => lane.id === id)
  return content.nodes.some((node) => node.type === kind && node.id === id)
}

const view = (db: DB, row: MapRow, thread: Stored) => ({
  ...thread,
  replies: thread.posts.length - 1,
  element_removed: !hasElement(db, row, thread.ref),
})

const order = (a: Stored, b: Stored) =>
  a.state === b.state ? a.id - b.id : a.state === 'открыт' ? -1 : 1

const Seen = z.string().nullable()
const PostBody = z.strictObject({
  ref: z.string(),
  field: z.string().min(1).optional(),
  text: z.string(),
  seen_load: Seen,
  request_id: z.uuid(),
})
const ReplyBody = z.strictObject({ text: z.string(), seen_load: Seen, request_id: z.uuid() })
const StateBody = z.strictObject({ state: z.enum(['открыт', 'решён']), seen_load: Seen })
const RestoreBody = z.strictObject({ seen_load: Seen })

const invalid = (detail: string) => problem(422, 'Refused', 'COMMENT_INVALID_POST', detail)
const missing = () =>
  problem(404, 'Not Found', 'COMMENT_NOT_FOUND', 'Такой ветки комментариев в карте нет.')

export function commentHandlers(db: DB, store: CommentStore) {
  const now = () => new Date().toISOString()

  // Карта запроса: вход, проект и карта; у записи ещё ворота правки — карта не только для чтения и вид не устарел.
  const target = (params: PathParams, cookies: Record<string, string>, seen?: string | null) => {
    const user = signedIn(db, cookies)
    if (!user) return unauthorized()
    const project = db.project.findFirst({ where: { id: { equals: String(params.id) } } })
    const row = project ? mapOf(db, project.id, String(params.map)) : null
    if (!project || !row) return notFound()
    if (seen === undefined) return { user, row, threads: store.of(row) }
    if (row.readOnly || project.state === 'archived') {
      return problem(409, 'Refused', 'EXCHANGE_MAP_READ_ONLY', 'Карта открыта только для чтения.')
    }
    if (seen !== row.loadedAt) {
      return problem(409, 'Refused', 'EXCHANGE_MAP_VIEW_STALE', 'Карту загрузили из файлов.')
    }
    return { user, row, threads: store.of(row) }
  }

  const write = async <T extends z.ZodType<{ seen_load: string | null }>>(
    request: Request,
    schema: T,
  ) => schema.safeParse(await request.json().catch(() => null)).data

  return [
    http.get('/api/projects/:id/maps/:map/comments', ({ params, request, cookies }) => {
      const found = target(params, cookies)
      if (found instanceof Response) return found
      const { row, threads } = found
      const query = new URL(request.url).searchParams
      const ref = query.get('ref')
      const state = query.get('state')
      const open = threads.threads.filter((thread) => thread.state === 'открыт').length
      return HttpResponse.json({
        data: {
          map: row.map,
          counts: { open, resolved: threads.threads.length - open },
          threads: threads.threads
            .filter(
              (thread) =>
                (ref === null || thread.ref === ref) && (state === null || thread.state === state),
            )
            .sort(order)
            .map((thread) => view(db, row, thread)),
        },
      })
    }),

    http.post('/api/projects/:id/maps/:map/comments', async ({ params, request, cookies }) => {
      const body = await write(request, PostBody)
      const found = target(params, cookies, body?.seen_load)
      if (found instanceof Response) return found
      const { user, row, threads } = found
      if (!body || body.text.trim() === '') return invalid('Текста комментария нет.')
      const again = threads.requests.get(body.request_id)
      const repeated = threads.threads.find(({ id }) => id === again)
      if (repeated) return HttpResponse.json({ data: view(db, row, repeated) })
      if (!hasElement(db, row, body.ref)) return invalid('Нет такого элемента.')
      const thread: Stored = {
        id: threads.next,
        ref: body.ref,
        ...(body.field !== undefined && { field: body.field }),
        state: 'открыт',
        posts: [{ by: user.name, at: now(), text: body.text.trim() }],
      }
      threads.next += 1
      threads.threads.push(thread)
      threads.requests.set(body.request_id, thread.id)
      threads.changedAt = now()
      return HttpResponse.json({ data: view(db, row, thread) })
    }),

    http.post(
      '/api/projects/:id/maps/:map/comments/:n/posts',
      async ({ params, request, cookies }) => {
        const body = await write(request, ReplyBody)
        const found = target(params, cookies, body?.seen_load)
        if (found instanceof Response) return found
        const { user, row, threads } = found
        if (!body || body.text.trim() === '') return invalid('Текста ответа нет.')
        const thread = threads.threads.find(({ id }) => String(id) === params.n)
        if (!thread) return missing()
        if (threads.requests.get(body.request_id) !== thread.id) {
          thread.posts.push({ by: user.name, at: now(), text: body.text.trim() })
          threads.requests.set(body.request_id, thread.id)
          threads.changedAt = now()
        }
        return HttpResponse.json({ data: view(db, row, thread) })
      },
    ),

    http.post(
      '/api/projects/:id/maps/:map/comments/:n/state',
      async ({ params, request, cookies }) => {
        const body = await write(request, StateBody)
        const found = target(params, cookies, body?.seen_load)
        if (found instanceof Response) return found
        const { user, row, threads } = found
        if (!body) return invalid('Состояние ветки — открыт или решён.')
        const thread = threads.threads.find(({ id }) => String(id) === params.n)
        if (!thread) return missing()
        if (thread.state === body.state) {
          const code = body.state === 'решён' ? 'COMMENT_ALREADY_RESOLVED' : 'COMMENT_NOT_RESOLVED'
          return problem(409, 'Refused', code, 'Ветка уже в этом состоянии.')
        }
        thread.state = body.state
        if (body.state === 'решён') thread.resolved = { by: user.name, at: now() }
        else delete thread.resolved
        threads.changedAt = now()
        return HttpResponse.json({ data: view(db, row, thread) })
      },
    ),

    http.delete('/api/projects/:id/maps/:map/comments/:n', ({ params, request, cookies }) => {
      const seen = new URL(request.url).searchParams.get('seen_load')
      const found = target(params, cookies, seen)
      if (found instanceof Response) return found
      const { row, threads } = found
      const thread = threads.threads.find(({ id }) => String(id) === params.n)
      if (!thread) return missing()
      threads.threads = threads.threads.filter((item) => item !== thread)
      threads.removed.set(thread.id, { thread, load: row.loadedAt })
      threads.changedAt = now()
      return new HttpResponse(null, { status: 204 })
    }),

    http.post(
      '/api/projects/:id/maps/:map/comments/:n/restore',
      async ({ params, request, cookies }) => {
        const body = await write(request, RestoreBody)
        const found = target(params, cookies, body?.seen_load)
        if (found instanceof Response) return found
        const { row, threads } = found
        if (!body) return invalid('Тело запроса не по форме.')
        const removed = threads.removed.get(Number(params.n))
        if (!removed) return missing()
        if (removed.load !== row.loadedAt) {
          return problem(
            409,
            'Refused',
            'COMMENT_RESTORE_UNAVAILABLE',
            'Карту перенесли из файлов.',
          )
        }
        threads.removed.delete(removed.thread.id)
        threads.threads.push(removed.thread)
        threads.changedAt = now()
        return HttpResponse.json({ data: view(db, row, removed.thread) })
      },
    ),
  ]
}
