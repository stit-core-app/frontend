import type { TextKey } from '@/shared/i18n'
import type { XpmLane, XpmLink, XpmMap, XpmNode } from '../model/schema'

export type ElementKind = 'point' | 'trigger' | 'event' | 'lane' | 'link'

export type MapElement =
  | { kind: 'point' | 'trigger' | 'event'; node: XpmNode; lane: XpmLane | undefined }
  | { kind: 'lane'; lane: XpmLane; index: number }
  | { kind: 'link'; link: XpmLink }

// Элемент карты по адресу «вид-id»: вид в адресе нужен, потому что у дорожки и узла id бывает одинаковым. У линии id —
// её концы через «>».
export function elementAt(map: XpmMap, address: string): MapElement | null {
  const [, kind, id] = /^(lane|point|trigger|event|link)-(.+)$/.exec(address) ?? []
  if (kind === 'link') {
    const link = map.links?.find(({ from, to }) => `${from}>${to}` === id)
    return link ? { kind, link } : null
  }
  if (kind === 'lane') {
    const index = map.lanes.findIndex((lane) => lane.id === id)
    const lane = map.lanes[index]
    return lane ? { kind, lane, index } : null
  }
  const node = map.nodes.find((item) => item.type === kind && item.id === id)
  if (!node) return null
  return { kind: node.type, node, lane: map.lanes.find((lane) => lane.id === node.lane) }
}

export interface BlockItem {
  text: string
  // Имя канала пункта; пустая строка — канала нет.
  channel: string
  // Пометка средства: есть, строим или кандидат; пустая строка — без пометки.
  status: string
  thing: boolean
}

export interface BlockBarrier {
  text: string
  basis: string
  remedies: BlockItem[]
}

export interface DecisionTable {
  columns: string[]
  rows: string[][]
  // Последний столбец: у точки — вердикт строки, у триггера — куда ведёт ветка; null — его нет.
  last: 'verdict' | 'to' | null
}

export type ListKey =
  | 'in'
  | 'actions'
  | 'means'
  | 'out'
  | 'thoughts'
  | 'feelings'
  | 'insights'
  | 'ideas'

export type BlockGroup =
  | { key: ListKey; items: BlockItem[] }
  | { key: 'barriers'; barriers: BlockBarrier[] }
  | { key: 'table'; table: DecisionTable }
  | { key: 'own'; title: string; items: BlockItem[] }

type Item =
  | string
  | { text: string; channel?: string | undefined; status?: string; nature?: string | undefined }

const TAIL: readonly ListKey[] = ['out', 'thoughts', 'feelings', 'insights', 'ideas']

// Подразделы блока под точкой по порядку нотации; пустых нет. Каналы точки — плашки под именем, не подраздел.
export function blockGroups(node: XpmNode, map: XpmMap): BlockGroup[] {
  const channel = (id: string | undefined) =>
    id ? (map.channels?.find((item) => item.id === id)?.name ?? id) : ''
  const item = (value: Item): BlockItem =>
    typeof value === 'string'
      ? { text: value, channel: '', status: '', thing: false }
      : {
          text: value.text,
          channel: channel(value.channel),
          status: value.status ?? '',
          thing: value.nature === 'вещь',
        }
  const list = (key: ListKey, values: readonly Item[] | undefined): BlockGroup => ({
    key,
    items: (values ?? []).map(item),
  })
  const groups: BlockGroup[] = [
    list('in', node.in),
    list('actions', node.actions),
    { key: 'table', table: decisionTable(node, map) },
    {
      key: 'barriers',
      barriers: (node.barriers ?? []).map((barrier) => ({
        text: barrier.text,
        basis: barrier.basis ?? '',
        remedies: (barrier.remedies ?? []).map(item),
      })),
    },
    list('means', node.means),
    ...TAIL.map((key) => list(key, node[key])),
    ...Object.entries(node.sections ?? {}).map(
      ([title, values]): BlockGroup => ({ key: 'own', title, items: values.map(item) }),
    ),
  ]
  return groups.filter((group) => {
    if (group.key === 'table') return group.table.rows.length > 0
    if (group.key === 'barriers') return group.barriers.length > 0
    return group.items.length > 0
  })
}

// Таблица решений: у точки последний столбец — вердикт, у триггера — имя узла, куда ведёт ветка; узла на карте нет —
// его id.
export function decisionTable(node: XpmNode, map: XpmMap): DecisionTable {
  const rows = node.table?.rows ?? []
  const columns = node.table?.columns ?? []
  const last = node.type === 'trigger' ? 'to' : 'verdict'
  if (rows.every((row) => row[last] === undefined)) {
    return { columns, rows: rows.map((row) => row.cells), last: null }
  }
  const end = (row: (typeof rows)[number]) =>
    last === 'to' ? (row.to === undefined ? '' : titleOf(map, row.to)) : (row.verdict ?? '')
  return { columns, rows: rows.map((row) => [...row.cells, end(row)]), last }
}

export type PropertyKey =
  | 'lane'
  | 'row'
  | 'basis'
  | 'edge'
  | 'optional'
  | 'condition'
  | 'control'
  | 'control-reason'
  | 'wip'
  | 'joint'
  | 'role'
  | 'attach'
  | 'source'
  | 'code'
  | 'note'
  | 'lane-kind'
  | 'lane-form'
  | 'lane-external'
  | 'lane-rows'
  | 'link-from'
  | 'link-to'
  | 'link-type'
  | 'link-direction'
  | 'link-gap'
  | 'link-back'
  | 'link-channel'
  | 'link-label'
  | 'link-delay-time'
  | 'link-delay-reason'

export interface Property {
  key: PropertyKey
  // Значение словами; признак — true, его слово «да» берёт экран.
  value: string | true
}

// Подписи свойств и подразделов блока — одни в панели элемента и в поиске по карте.
export const PROPERTY_LABEL: Record<PropertyKey, TextKey> = {
  lane: 'karta.pravka-karty.point-lane.label',
  row: 'karta.podrobnosti-elementa.row.label',
  basis: 'karta.pravka-karty.point-basis.label',
  edge: 'karta.pravka-karty.point-edge.label',
  optional: 'karta.pravka-karty.point-optional.label',
  condition: 'karta.pravka-karty.point-condition.label',
  control: 'karta.pravka-karty.point-control.label',
  'control-reason': 'karta.pravka-karty.point-control-reason.label',
  wip: 'karta.pravka-karty.point-wip.label',
  joint: 'karta.podrobnosti-elementa.joint.label',
  role: 'karta.pravka-karty.event-role.label',
  attach: 'karta.pravka-karty.event-attach.label',
  source: 'karta.pravka-karty.event-source.label',
  code: 'karta.pravka-karty.event-code.label',
  note: 'karta.pravka-karty.point-note.label',
  'lane-kind': 'karta.pravka-karty.lane-kind.label',
  'lane-form': 'karta.pravka-karty.lane-form.label',
  'lane-external': 'karta.pravka-karty.lane-external.label',
  'lane-rows': 'karta.pravka-karty.lane-rows.label',
  'link-from': 'karta.podrobnosti-elementa.lines-from.label',
  'link-to': 'karta.podrobnosti-elementa.lines-to.label',
  'link-type': 'karta.pravka-karty.link-type.label',
  'link-direction': 'karta.pravka-karty.link-direction.label',
  'link-gap': 'karta.pravka-karty.link-gap.label',
  'link-back': 'karta.pravka-karty.link-back.label',
  'link-channel': 'karta.pravka-karty.link-channel.label',
  'link-label': 'karta.pravka-karty.link-label.label',
  'link-delay-time': 'karta.pravka-karty.link-delay-time.label',
  'link-delay-reason': 'karta.pravka-karty.link-delay-reason.label',
}

export const GROUP_LABEL: Record<ListKey | 'channels' | 'barriers' | 'table', TextKey> = {
  channels: 'karta.blok-pod-tochkoj.channels.label',
  in: 'karta.blok-pod-tochkoj.in.label',
  actions: 'karta.blok-pod-tochkoj.actions.label',
  table: 'karta.blok-pod-tochkoj.table.label',
  barriers: 'karta.blok-pod-tochkoj.barriers.label',
  means: 'karta.blok-pod-tochkoj.means.label',
  out: 'karta.blok-pod-tochkoj.out.label',
  thoughts: 'karta.blok-pod-tochkoj.thoughts.label',
  feelings: 'karta.blok-pod-tochkoj.feelings.label',
  insights: 'karta.blok-pod-tochkoj.insights.label',
  ideas: 'karta.blok-pod-tochkoj.ideas.label',
}

// Свойства элемента по его виду в порядке экрана; пустых нет.
export function propertiesOf(element: MapElement, map: XpmMap): Property[] {
  const pairs =
    element.kind === 'lane'
      ? laneProperties(element.lane, map)
      : element.kind === 'link'
        ? linkProperties(element.link, map)
        : nodeProperties(element, map)
  return pairs.flatMap(([key, value]) =>
    value === undefined || value === false || value === '' ? [] : [{ key, value }],
  )
}

function nodeProperties(
  { node, lane }: Extract<MapElement, { node: XpmNode }>,
  map: XpmMap,
): [PropertyKey, string | boolean | undefined][] {
  const row = lane?.rows?.find((item) => item.id === node.row)
  const joint = node.joint?.map((who) => (typeof who === 'string' ? who : who.name)).join(', ')
  return [
    ['role', node.role],
    ['lane', lane?.name ?? node.lane],
    ['row', row?.name ?? node.row],
    ['attach', node.attach && titleOf(map, node.attach)],
    ['source', node.source],
    ['code', node.code],
    ['basis', node.basis],
    ['edge', node.edge],
    ['optional', node.optional],
    ['condition', node.condition],
    ['control', node.control === 'вне контроля'],
    ['control-reason', node.control_reason],
    ['wip', node.wip],
    ['joint', joint],
    ['note', node.note],
  ]
}

function laneProperties(lane: XpmLane, map: XpmMap): [PropertyKey, string | boolean | undefined][] {
  const rows = lane.rows
    ?.map((row) => row.name ?? channelOf(map, row.channel))
    .filter(Boolean)
    .join(', ')
  return [
    ['lane-kind', lane.kind],
    ['lane-form', lane.form ?? 'человек'],
    ['lane-external', lane.external],
    ['lane-rows', rows],
  ]
}

// Признаки линии тока — штриховая и возврат; у взаимодействия — направление.
function linkProperties(link: XpmLink, map: XpmMap): [PropertyKey, string | boolean | undefined][] {
  const flow = link.type === 'ток'
  return [
    ['link-from', titleOf(map, link.from)],
    ['link-to', titleOf(map, link.to)],
    ['link-type', link.type],
    ['link-direction', flow ? undefined : link.direction],
    ['link-gap', flow && link.style === 'штриховая'],
    ['link-back', flow && link.back],
    ['link-channel', link.channel && channelOf(map, link.channel)],
    ['link-label', link.label],
    ['link-delay-time', link.delay?.time],
    ['link-delay-reason', link.delay?.reason],
  ]
}

// Узел словами — «имя, номер»: так его называет выбор точки в правке; узла нет — его id.
export function nameOf(map: XpmMap, id: string): string {
  const node = map.nodes.find((item) => item.id === id)
  return node ? `${node.name}, ${node.id}` : id
}

// Узел словами в панели — его имя, как у знака на карте; узла нет — его id.
const titleOf = (map: XpmMap, id: string) => map.nodes.find((item) => item.id === id)?.name ?? id

// Канал именем; канала нет среди каналов карты — его id.
const channelOf = (map: XpmMap, id: string | undefined) =>
  map.channels?.find((item) => item.id === id)?.name ?? id ?? ''

// Связи элемента с методами и частями стратегии; у линии их нет.
export function refsOf(element: MapElement) {
  if (element.kind === 'link') return []
  return (element.kind === 'lane' ? element.lane.refs : element.node.refs) ?? []
}

// Строка «Линий»: линия и id знака на другом конце; подписи, канала или задержки нет — пустая строка.
export interface LineRow {
  link: XpmLink
  other: string
  label: string
  channel: string
  delay: string
}

export interface NodeLines {
  from: LineRow[]
  to: LineRow[]
  contact: LineRow[]
}

const lineRow = (map: XpmMap, link: XpmLink, other: string): LineRow => ({
  link,
  other,
  label: link.label ?? '',
  channel: link.channel ? channelOf(map, link.channel) : '',
  delay: link.delay?.time ?? '',
})

// «Линии» узла: «Откуда» — ток в него, «Куда» — ток из него, «Взаимодействия» — с любого конца.
export function linesOf(id: string, map: XpmMap): NodeLines {
  const lines: NodeLines = { from: [], to: [], contact: [] }
  for (const link of map.links ?? []) {
    const other = link.from === id ? link.to : link.to === id ? link.from : null
    if (other === null) continue
    const group = link.type === 'взаимодействие' ? 'contact' : link.to === id ? 'from' : 'to'
    lines[group].push(lineRow(map, link, other))
  }
  return lines
}

// «Взаимодействия» дорожки: другой конец — знак вне её, а если оба конца на ней — конец линии.
export function laneContacts(lane: string, map: XpmMap): LineRow[] {
  const own = new Set(map.nodes.filter((node) => node.lane === lane).map((node) => node.id))
  return (map.links ?? [])
    .filter((link) => link.type === 'взаимодействие' && (own.has(link.from) || own.has(link.to)))
    .map((link) =>
      lineRow(map, link, own.has(link.to) && !own.has(link.from) ? link.from : link.to),
    )
}
