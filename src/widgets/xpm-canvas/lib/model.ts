import type { XpmMap, XpmNode } from '@/entities/xpm-map'
import { get } from './access'
import type { Channel } from './channels'

export type Direction = 'R' | 'L' | 'U' | 'D'
type Corridor = NonNullable<XpmMap['corridors']>[number]
type Zone = NonNullable<XpmMap['zones']>[number]
type Stage = NonNullable<XpmMap['stages']>[number]

// Линия для раскладки: ток, взаимодействие или ножка вехи. row — строка таблицы решений триггера, из которой
// идёт ветка; vertex — вершина ромба, которую линия заняла (правый край знака — null).
export interface Wire {
  n: number
  kind: 'flow' | 'touch' | 'leg'
  from: string
  to: string
  dashed: boolean
  back: boolean
  sync: boolean
  label: string
  channel: string
  delay: { time: string; reason: string } | null
  // Наклонное взаимодействие: концы стоят в разных столбцах.
  slant: boolean
  row: number | null
  vertex: Direction | null
}

export interface Row {
  lane: string
  id: string
  name: string
}

export interface Model {
  nodes: Map<string, XpmNode>
  ids: string[]
  lanes: XpmMap['lanes']
  rows: Row[]
  rowOf: Map<string, number>
  wires: Wire[]
  // Точка, к которой пристыкована веха.
  attach: Map<string, string>
  corridors: Corridor[]
  // События ряда вех: вехи и события внутри коридоров; остальные узлы стоят в рядах дорожек.
  strip: string[]
  placed: string[]
  zones: Zone[]
  stages: Stage[]
  channels: Map<string, string>
  // Каналы целиком: у плашки под именем точки ещё пояснение, слово и значок.
  channelInfo: Map<string, Channel>
  // Линии карты как есть: по ним соседи передают каналы, по ним же считается вид тока в подсказке линии.
  links: NonNullable<XpmMap['links']>
}

const PLAIN = {
  dashed: false,
  back: false,
  sync: false,
  label: '',
  channel: '',
  delay: null,
  slant: false,
  row: null,
  vertex: null,
} as const

export const legWire = (from: string, to: string): Wire => ({
  ...PLAIN,
  n: -1,
  kind: 'leg',
  from,
  to,
})

// Карта из файла, приведённая к тому, что можно разложить. Битая ссылка холст не роняет: линию, зону или
// коридор без узла на карте он не рисует — их называет проверка слоя.
// Каналы карты — по самому списку каналов: правка узла его не меняет, и подписи получают те же справочники.
const books = new WeakMap<object, Pick<Model, 'channels' | 'channelInfo'>>()
const NO_CHANNELS: NonNullable<XpmMap['channels']> = []

function bookOf(list: NonNullable<XpmMap['channels']>) {
  const known = books.get(list)
  if (known) return known
  const book = {
    channels: new Map(list.map((channel) => [channel.id, channel.name])),
    channelInfo: new Map(list.map((channel) => [channel.id, channel])),
  }
  books.set(list, book)
  return book
}

export function buildModel(map: XpmMap): Model {
  const { channels, channelInfo } = bookOf(map.channels ?? NO_CHANNELS)
  const rows = map.lanes.flatMap((lane): Row[] =>
    (lane.rows?.length ? lane.rows : [{ id: '', name: '', channel: '' }]).map((row) => ({
      lane: lane.id,
      id: row.id,
      name: row.name ?? channels.get(row.channel ?? '') ?? '',
    })),
  )
  const nodes = new Map<string, XpmNode>()
  const rowOf = new Map<string, number>()
  for (const node of map.nodes) {
    const first = rows.findIndex((row) => row.lane === node.lane)
    if (first < 0 || nodes.has(node.id)) continue
    const own = rows.findIndex((row) => row.lane === node.lane && row.id === node.row)
    nodes.set(node.id, node)
    rowOf.set(node.id, own < 0 ? first : own)
  }

  const attach = new Map<string, string>()
  for (const [id, node] of nodes) {
    if (node.role === 'веха' && node.attach && nodes.get(node.attach)?.type === 'point') {
      attach.set(id, node.attach)
    }
  }
  const links = map.links ?? []
  const starts = (id: string) =>
    links.some((x) => x.type === 'ток' && x.from === id && nodes.get(x.to)?.type === 'point')
  const corridors = (map.corridors ?? []).filter(
    (x) =>
      attach.has(x.from) &&
      (x.to === undefined || attach.has(x.to)) &&
      nodes.get(x.event)?.type === 'event' &&
      !attach.has(x.event) &&
      starts(x.event),
  )
  const inner = new Set(corridors.map((x) => x.event))
  const strip = [...nodes.keys()].filter((id) => attach.has(id) || inner.has(id))

  const wires: Wire[] = []
  const add = (wire: Omit<Wire, 'n'>) => {
    const { from, to } = wire
    if (!nodes.has(from) || !nodes.has(to) || from === to || strip.includes(to)) return
    if (wire.kind === 'touch' && (strip.includes(from) || rowOf.get(from) === rowOf.get(to))) return
    if (attach.has(from)) return
    wires.push({ ...wire, n: wires.length })
  }
  for (const link of links) {
    add({
      ...PLAIN,
      kind: link.type === 'ток' ? 'flow' : 'touch',
      from: link.from,
      to: link.to,
      dashed: link.style === 'штриховая',
      back: link.back === true,
      sync: link.direction === 'синхронное',
      label: link.label ?? '',
      channel: link.channel ?? '',
      delay: link.delay ? { time: link.delay.time ?? '', reason: link.delay.reason ?? '' } : null,
      slant: link.delay !== undefined,
    })
  }
  for (const [id, node] of nodes) {
    if (node.type !== 'trigger') continue
    node.table?.rows.forEach((row, index) => {
      if (row.to === undefined) return
      add({ ...PLAIN, kind: 'flow', from: id, to: row.to, row: index, label: row.label ?? '' })
    })
  }

  return {
    nodes,
    ids: [...nodes.keys()],
    lanes: map.lanes,
    rows,
    rowOf,
    wires,
    attach,
    corridors,
    strip,
    placed: [...nodes.keys()].filter((id) => !strip.includes(id)),
    zones: (map.zones ?? []).filter((zone) =>
      [zone.from, zone.to].every((id) => nodes.has(id) && !strip.includes(id)),
    ),
    stages: (map.stages ?? []).filter((stage) => nodes.has(stage.from)),
    channels,
    channelInfo,
    links,
  }
}

export const nodeOf = (model: Model, id: string) => get(model.nodes, id)

export const rowIndex = (model: Model, id: string) => get(model.rowOf, id)
