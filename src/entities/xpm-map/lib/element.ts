import type { XpmLane, XpmMap, XpmNode } from '../model/schema'

export type ElementKind = 'point' | 'trigger' | 'event' | 'lane'

export type MapElement =
  | { kind: 'point' | 'trigger' | 'event'; node: XpmNode; lane: XpmLane | undefined }
  | { kind: 'lane'; lane: XpmLane; index: number }

// Элемент карты по адресу «вид-id»: вид в адресе нужен, потому что у дорожки и узла id бывает одинаковым.
export function elementAt(map: XpmMap, address: string): MapElement | null {
  const [, kind, id] = /^(lane|point|trigger|event)-(.+)$/.exec(address) ?? []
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

// Таблица решений: у точки последний столбец — вердикт, у триггера — имя и номер узла, куда ведёт ветка.
export function decisionTable(node: XpmNode, map: XpmMap): DecisionTable {
  const rows = node.table?.rows ?? []
  const columns = node.table?.columns ?? []
  const last = node.type === 'trigger' ? 'to' : 'verdict'
  if (rows.every((row) => row[last] === undefined)) {
    return { columns, rows: rows.map((row) => row.cells), last: null }
  }
  const named = (id: string) => {
    const target = map.nodes.find((item) => item.id === id)
    return target ? `${target.name}, ${target.id}` : id
  }
  const end = (row: (typeof rows)[number]) =>
    last === 'to' ? (row.to === undefined ? '' : named(row.to)) : (row.verdict ?? '')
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

export interface Property {
  key: PropertyKey
  // Значение словами; признак — true, его слово «да» берёт экран.
  value: string | true
}

// Свойства элемента по его виду в порядке экрана; пустых нет.
export function propertiesOf(element: MapElement, map: XpmMap): Property[] {
  const pairs: [PropertyKey, string | boolean | undefined][] =
    element.kind === 'lane' ? laneProperties(element.lane, map) : nodeProperties(element, map)
  return pairs.flatMap(([key, value]) =>
    value === undefined || value === false || value === '' ? [] : [{ key, value }],
  )
}

function nodeProperties(
  { node, lane }: Extract<MapElement, { node: XpmNode }>,
  map: XpmMap,
): [PropertyKey, string | boolean | undefined][] {
  const row = lane?.rows?.find((item) => item.id === node.row)
  const attach = map.nodes.find((item) => item.id === node.attach)
  const joint = node.joint?.map((who) => (typeof who === 'string' ? who : who.name)).join(', ')
  return [
    ['role', node.role],
    ['lane', lane?.name ?? node.lane],
    ['row', row?.name ?? node.row],
    ['attach', attach ? `${attach.name}, ${attach.id}` : node.attach],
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
  const channel = (id: string | undefined) =>
    map.channels?.find((item) => item.id === id)?.name ?? id ?? ''
  const rows = lane.rows
    ?.map((row) => row.name ?? channel(row.channel))
    .filter(Boolean)
    .join(', ')
  return [
    ['lane-kind', lane.kind],
    ['lane-form', lane.form ?? 'человек'],
    ['lane-external', lane.external],
    ['lane-rows', rows],
    ['note', lane.note],
  ]
}

// Связи элемента с методами и частями стратегии.
export const refsOf = (element: MapElement) =>
  (element.kind === 'lane' ? element.lane.refs : element.node.refs) ?? []
