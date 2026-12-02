import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import { contentOf, mapOf } from './maps'
import { conflict, notFound, signedIn, unauthorized, unprocessable } from './session'

// Правка карты — как у бэкенда: действие над элементом по адресу, новое значение, версия, которую видел кабинет,
// и ключ запроса. Повтор с тем же ключом отвечает прежним итогом и карту второй раз не меняет.
const ChangeSchema = z.object({
  action: z.enum(['add', 'edit', 'connect', 'move']),
  target: z.object({ ref: z.string(), field: z.string().optional() }),
  value: z.unknown(),
  expected_version: z.number().int(),
  request_id: z.string().min(1),
})

const Kind = z.enum(['point', 'trigger', 'event'])
const NodeSchema = z.looseObject({ id: z.string(), type: Kind, lane: z.string() })
const ContentSchema = z.looseObject({
  lanes: z.array(z.looseObject({ id: z.string() })),
  nodes: z.array(NodeSchema),
  links: z.array(z.looseObject({ from: z.string(), to: z.string() })).optional(),
})
const NewNodeSchema = z.looseObject({ type: Kind, lane: z.string(), name: z.string().min(1) })
const LinkSchema = z.looseObject({
  from: z.string(),
  to: z.string(),
  type: z.enum(['ток', 'взаимодействие']),
})
const PlaceSchema = z.object({ lane: z.string(), at: z.number().int().min(0) })
// Адрес элемента — xpm:<вид>:<карта>/<id>; у нового узла id ещё нет, его выдаёт сервер.
const REF = /^xpm:([a-z]+):[^/]+\/(.+)$/

type Content = z.infer<typeof ContentSchema>
type Change = z.infer<typeof ChangeSchema>

interface Item {
  ref: string
  field?: string
  op: 'добавление' | 'изменение'
  before?: unknown
  after: unknown
}

// Отказ с кодом причины: карта после такой правки была бы неверной.
class Refused extends Error {
  readonly code: string

  constructor(code: string) {
    super(code)
    this.code = code
  }
}

// Номер нового узла — следующий за самым большим его вида: точки — «1», «2», триггеры — Т1, события — С1.
const PREFIX = { point: '', trigger: 'Т', event: 'С' } as const

function nextId(nodes: Content['nodes'], type: z.infer<typeof Kind>): string {
  const prefix = PREFIX[type]
  const own = new RegExp(`^${prefix}(\\d+)$`)
  const top = Math.max(0, ...nodes.map(({ id }) => Number(own.exec(id)?.[1] ?? 0)))
  return `${prefix}${top + 1}`
}

function laneOf(content: Content, id: string) {
  const lane = content.lanes.find((item) => item.id === id)
  if (!lane) throw new Refused('REFERENCE_BROKEN')
  return lane
}

function nodeOf(content: Content, id: string) {
  const node = content.nodes.find((item) => item.id === id)
  if (!node) throw new Refused('REFERENCE_BROKEN')
  return node
}

function elementOf(content: Content, ref: string) {
  const [, kind, id = ''] = REF.exec(ref) ?? []
  if (kind === 'lane') return laneOf(content, id)
  const node = nodeOf(content, id)
  if (node.type !== kind) throw new Refused('REFERENCE_BROKEN')
  return node
}

function apply(content: Content, { action, target, value }: Change, map: string): Item[] {
  if (action === 'add') {
    const draft = NewNodeSchema.parse(value)
    laneOf(content, draft.lane)
    const node = { ...draft, id: nextId(content.nodes, draft.type) }
    content.nodes.push(node)
    return [{ ref: `xpm:${node.type}:${map}/${node.id}`, op: 'добавление', after: node }]
  }
  if (action === 'connect') {
    const link = LinkSchema.parse(value)
    nodeOf(content, link.from)
    nodeOf(content, link.to)
    const links = content.links ?? []
    if (links.some(({ from, to }) => from === link.from && to === link.to)) {
      throw new Refused('LINK_EXISTS')
    }
    content.links = [...links, link]
    return [{ ref: `xpm:map:${map}`, field: 'links', op: 'добавление', after: link }]
  }
  const element = elementOf(content, target.ref)
  if (action === 'move') {
    const place = PlaceSchema.parse(value)
    laneOf(content, place.lane)
    const items = (['lane', 'at'] as const).map(
      (field): Item => ({
        ref: target.ref,
        field,
        op: 'изменение',
        before: element[field],
        after: place[field],
      }),
    )
    Object.assign(element, place)
    return items
  }
  const { field } = target
  if (field === undefined || field === 'id' || field === 'type') throw new Refused('CHANGE_INVALID')
  const before = element[field]
  element[field] = value
  return [{ ref: target.ref, field, op: 'изменение', before, after: value }]
}

export function changeHandlers(db: DB) {
  // Итог по ключу запроса: ответ на повтор той же правки.
  const done = new Map<string, unknown>()

  return [
    http.post('/api/projects/:id/maps/:map/changes', async ({ params, request, cookies }) => {
      const user = signedIn(db, cookies)
      if (!user) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return notFound()
      const parsed = ChangeSchema.safeParse(await request.json().catch(() => null))
      if (!parsed.success) return unprocessable('CHANGE_INVALID')
      const change = parsed.data
      const key = `${map.id}:${change.request_id}`
      const repeated = done.get(key)
      if (repeated !== undefined) return HttpResponse.json(repeated)
      if (map.readOnly) return conflict('READ_ONLY')
      if (change.expected_version !== map.version) return conflict('STALE_VERSION')

      const content = ContentSchema.parse(contentOf(db, map))
      let items: Item[]
      try {
        items = apply(content, change, map.map)
      } catch (error) {
        return unprocessable(error instanceof Refused ? error.code : 'CHANGE_INVALID')
      }
      const version = map.version + 1
      db.map.update({
        where: { id: { equals: map.id } },
        data: {
          content: JSON.stringify(content),
          version,
          lastChangeAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          lastChangeBy: user.name,
        },
      })
      const result = { data: { n: version, version, state: null, items } }
      done.set(key, result)
      return HttpResponse.json(result)
    }),
  ]
}
