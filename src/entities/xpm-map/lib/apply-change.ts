import { z } from 'zod'
import type { ChangeDraft } from '@/entities/change/@x/xpm-map'
import {
  XpmLaneSchema,
  XpmLinkSchema,
  type XpmMap,
  type XpmNode,
  XpmNodeSchema,
} from '../model/schema'

// Адрес элемента карты — xpm:<вид>:<карта>/<id>.
const REF = /^xpm:([a-z]+):[^/]+\/(.+)$/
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
// сервер.
export function applyChange(map: XpmMap, { action, target, value }: ChangeDraft): XpmMap {
  const fields = Fields.safeParse(value).data ?? {}
  if (action === 'add') {
    const draft = XpmNodeSchema.safeParse({ ...fields, id: '0' }).data
    if (!draft) return map
    return { ...map, nodes: [...map.nodes, { ...draft, id: nextNodeId(map.nodes, draft.type) }] }
  }
  if (action === 'connect') {
    const link = XpmLinkSchema.safeParse(value).data
    return link ? { ...map, links: [...(map.links ?? []), link] } : map
  }
  const [, kind, id] = REF.exec(target.ref) ?? []
  if (action === 'move') {
    const place = PlaceSchema.safeParse(value).data
    if (!place || target.field !== undefined) return map
    return {
      ...map,
      nodes: map.nodes.map((node) =>
        node.id === id && node.type === kind ? moved(node, place) : node,
      ),
    }
  }
  const change = fieldOf(target.field, value)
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
  return {
    ...map,
    nodes: map.nodes.map((node) =>
      node.id === id && node.type === kind
        ? (XpmNodeSchema.safeParse(present({ ...node, ...change })).data ?? node)
        : node,
    ),
  }
}

// Перенос — как у сервера: поля места из значения, null убирает поле; на другой дорожке ряд без нового значения
// снимается — ряды у дорожек свои.
function moved(node: XpmNode, place: z.infer<typeof PlaceSchema>): XpmNode {
  const lane = place.lane !== undefined && place.lane !== node.lane && !('row' in place)
  const fields = present({ ...node, ...place, ...(lane && { row: null }) })
  return XpmNodeSchema.safeParse(fields).data ?? node
}

// Правка одного поля: id и вид элемента не меняют.
function fieldOf(field: string | undefined, value: unknown) {
  if (field === undefined || field === 'id' || field === 'type') return undefined
  return { [field]: value }
}
