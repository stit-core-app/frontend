import { z } from 'zod'
import type { ChangeDraft } from '@/entities/change/@x/xpm-map'
import {
  XpmLaneSchema,
  XpmLinkSchema,
  type XpmMap,
  type XpmNode,
  XpmNodeSchema,
  type XpmZone,
  XpmZoneSchema,
} from '../model/schema'

// Адрес элемента карты — xpm:<вид>:<карта>/<id>; у карты целиком id нет.
const REF = /^xpm:([a-z]+):[^/]+\/(.+)$/
const MAP_REF = /^xpm:map:[^/]+$/
const PREFIX = { point: '', trigger: 'Т', event: 'С' } as const
const Fields = z.record(z.string(), z.unknown())
// Место узла при переносе: только изменённые поля; null — поле убрать.
const PlaceSchema = z.strictObject({
  lane: z.string().min(1).optional(),
  row: z.string().min(1).nullable().optional(),
  at: z.number().int().min(0).nullable().optional(),
})

// null — поле убрать, как у сервера.
const present = (fields: object) =>
  Object.fromEntries(Object.entries(fields).filter(([, item]) => item !== null))

const hasLane = (map: XpmMap, lane: unknown) => map.lanes.some(({ id }) => id === lane)
const hasNode = (map: XpmMap, node: unknown) => map.nodes.some(({ id }) => id === node)

// Адрес элемента карты по виду и id; у нового узла id нет — его выдаёт сервер.
export const elementRef = (map: string, kind: string, id?: string) =>
  id === undefined ? `xpm:${kind}:${map}` : `xpm:${kind}:${map}/${id}`

// Номер нового узла — как у сервера: на единицу больше любого номера его буквы (у «7.1» номер 7). Сервер помнит и
// номера удалённых узлов, поэтому его номер бывает больше — после ответа карта приходит заново, с номером сервера.
export function nextNodeId(nodes: readonly XpmNode[], type: XpmNode['type']): string {
  const prefix = PREFIX[type]
  const own = new RegExp(`^${prefix}(\\d+)(?:\\.|$)`)
  const top = Math.max(0, ...nodes.map(({ id }) => Number(own.exec(id)?.[1] ?? 0)))
  return `${prefix}${top + 1}`
}

// Правка на карте до ответа сервера — так, как её внесёт сервер. Правка не по схеме карту не меняет: её отклонит
// сервер. Не меняет её и правка, которая ссылается на то, чего на карте нет: такой знак карта не разложит.
export function applyChange(map: XpmMap, { action, target, value }: ChangeDraft): XpmMap {
  const fields = Fields.safeParse(value).data ?? {}
  if (action === 'add') {
    const draft = XpmNodeSchema.safeParse({ ...fields, id: '0' }).data
    if (!draft || !hasLane(map, draft.lane)) return map
    return { ...map, nodes: [...map.nodes, { ...draft, id: nextNodeId(map.nodes, draft.type) }] }
  }
  if (action === 'connect') {
    const link = XpmLinkSchema.safeParse(value).data
    if (!link || !hasNode(map, link.from) || !hasNode(map, link.to)) return map
    return { ...map, links: [...(map.links ?? []), link] }
  }
  // Поле карты целиком правят только линиями: так линию снимают.
  if (MAP_REF.test(target.ref)) {
    return action === 'edit' && target.field === 'links' ? withLinks(map, value) : map
  }
  const [, kind, id] = REF.exec(target.ref) ?? []
  if (action === 'remove' && target.field === undefined) return removed(map, kind, id)
  if (action === 'move') {
    const place = PlaceSchema.safeParse(value).data
    if (!place || target.field !== undefined) return map
    if (place.lane !== undefined && !hasLane(map, place.lane)) return map
    return {
      ...map,
      nodes: map.nodes.map((node) =>
        node.id === id && node.type === kind ? moved(node, place) : node,
      ),
    }
  }
  // Удаление поля — как правка значением null.
  const change = fieldOf(target.field, action === 'remove' ? null : value)
  if (!change) return map
  if (kind === 'lane') {
    return {
      ...map,
      lanes: map.lanes.map((lane) =>
        lane.id === id
          ? (XpmLaneSchema.safeParse(present({ ...lane, ...change })).data ?? lane)
          : lane,
      ),
    }
  }
  if (kind === 'zone' && map.zones) {
    return {
      ...map,
      zones: map.zones.map((zone) => (zone.id === id ? zoned(map, zone, change) : zone)),
    }
  }
  return {
    ...map,
    nodes: map.nodes.map((node) =>
      node.id === id && node.type === kind
        ? (XpmNodeSchema.safeParse(present({ ...node, ...change })).data ?? node)
        : node,
    ),
  }
}

// Правку можно повторить на свежей карте: элемент, который правят, тот же, что был, когда правку начали; новый узел
// встаёт на дорожку, которая есть, линия соединяет узлы, которые есть.
export function sameTarget(before: XpmMap, now: XpmMap, { action, target, value }: ChangeDraft) {
  const fields = Fields.safeParse(value).data ?? {}
  if (action === 'add') return hasLane(now, fields.lane)
  if (action === 'connect') return hasNode(now, fields.from) && hasNode(now, fields.to)
  if (MAP_REF.test(target.ref)) return JSON.stringify(before.links) === JSON.stringify(now.links)
  const [, kind, id] = REF.exec(target.ref) ?? []
  const was = elementOf(before, kind, id)
  return was !== undefined && JSON.stringify(was) === JSON.stringify(elementOf(now, kind, id))
}

function elementOf(map: XpmMap, kind: string | undefined, id: string | undefined) {
  if (kind === 'lane') return map.lanes.find((lane) => lane.id === id)
  if (kind === 'zone') return map.zones?.find((zone) => zone.id === id)
  return map.nodes.find((node) => node.id === id && node.type === kind)
}

// Линии карты целиком, как у сервера: null — линий не осталось, список не по схеме карту не меняет.
function withLinks(map: XpmMap, value: unknown): XpmMap {
  if (value === null) {
    const rest = { ...map }
    delete rest.links
    return rest
  }
  const links = z.array(XpmLinkSchema).safeParse(value).data
  return links ? { ...map, links } : map
}

// Удаление узла — как у сервера: вместе с его линиями.
function removed(map: XpmMap, kind: string | undefined, id: string | undefined): XpmMap {
  const gone = map.nodes.find((node) => node.id === id && node.type === kind)
  if (!gone) return map
  const links = map.links?.filter(({ from, to }) => from !== gone.id && to !== gone.id)
  return {
    ...map,
    nodes: map.nodes.filter((node) => node !== gone),
    ...(links && { links }),
  }
}

// Перенос — как у сервера: поля места из значения, null убирает поле; на другой дорожке ряд без нового значения
// снимается — ряды у дорожек свои.
function moved(node: XpmNode, place: z.infer<typeof PlaceSchema>): XpmNode {
  const lane = place.lane !== undefined && place.lane !== node.lane && !('row' in place)
  const fields = present({ ...node, ...place, ...(lane && { row: null }) })
  return XpmNodeSchema.safeParse(fields).data ?? node
}

// Поле зоны — как у сервера; участок, который ссылается на узел или дорожку, которых нет, зону не меняет.
function zoned(map: XpmMap, zone: XpmZone, change: Record<string, unknown>): XpmZone {
  const next = XpmZoneSchema.safeParse(present({ ...zone, ...change })).data
  if (!next || !hasNode(map, next.from) || !hasNode(map, next.to)) return zone
  return (next.lanes ?? []).every((lane) => hasLane(map, lane)) ? next : zone
}

// Правка одного поля: id и вид элемента не меняют.
function fieldOf(field: string | undefined, value: unknown) {
  if (field === undefined || field === 'id' || field === 'type') return undefined
  return { [field]: value }
}
