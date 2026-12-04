import type { XpmMap, XpmNode } from '@/entities/xpm-map'

export const DIRECTIONS = ['in', 'out', 'any'] as const

export type Direction = (typeof DIRECTIONS)[number]

// Выбор фильтра: канал карты и направление. У канала выбрано одно направление.
export interface Choice {
  id: string
  dir: Direction
}

export type MapChannel = NonNullable<XpmMap['channels']>[number]

// Плашка «Каналы» и фильтр — только когда у узлов карты два канала или больше: с одним фильтровать нечего.
const FEW = 2

const itemChannels = (items: XpmNode['in']) =>
  (items ?? []).flatMap((item) =>
    typeof item === 'string' || item.channel === undefined ? [] : [item.channel],
  )

// Канал у узла в направлении: вход — пункт «Входа» с этим каналом, выход — пункт «Выхода», любое — так или среди
// каналов узла.
export function hasChoice(node: XpmNode, { id, dir }: Choice): boolean {
  const entry = itemChannels(node.in).includes(id)
  const exit = itemChannels(node.out).includes(id)
  if (dir === 'in') return entry
  if (dir === 'out') return exit
  return entry || exit || (node.channels ?? []).includes(id)
}

// Каналы узлов карты — в порядке списка каналов карты.
export function usedChannels(map: XpmMap): MapChannel[] {
  const used = new Set(
    map.nodes.flatMap((node) => [
      ...(node.channels ?? []),
      ...itemChannels(node.in),
      ...itemChannels(node.out),
    ]),
  )
  return (map.channels ?? []).filter(({ id }) => used.has(id))
}

// Фильтровать есть что: у узлов карты два канала или больше.
export const hasFilter = (map: XpmMap) => usedChannels(map).length >= FEW

// Направление канала можно выбрать, если на карте есть узел с ним: иначе выбор дал бы пустую карту.
export const canChoose = (map: XpmMap, choice: Choice) =>
  map.nodes.some((node) => hasChoice(node, choice))

// Сколько узлов карты используют этот канал в любом направлении.
export const channelCount = (map: XpmMap, id: string): number =>
  map.nodes.filter((node) => hasChoice(node, { id, dir: 'any' })).length

// Доступные направления канала на карте: направления без узлов в окне не показываем.
export const channelDirs = (map: XpmMap, id: string): Direction[] =>
  DIRECTIONS.filter((dir) => canChoose(map, { id, dir }))

// Выбор, который действует на этой карте, — с каналом карты: канал есть у её узлов. Узла в выбранном направлении
// после правки карты может не остаться — тогда не подходит ни один узел, и выбор снимают крестиком.
export interface LiveChoice extends Choice {
  channel: MapChannel
}

export function liveChoices(map: XpmMap, choices: readonly Choice[]): LiveChoice[] {
  if (!hasFilter(map)) return []
  const used = usedChannels(map)
  return choices.flatMap((choice, index) => {
    const channel = used.find(({ id }) => id === choice.id)
    const first = choices.findIndex(({ id }) => id === choice.id) === index
    return channel && first ? [{ ...choice, channel }] : []
  })
}

// Нажали направление канала: нажатое — выбор канала снят, другое — заменяет прежнее, новый канал — в конец.
export function toggleChoice(choices: readonly Choice[], { id, dir }: Choice): Choice[] {
  const was = choices.find((choice) => choice.id === id)
  const rest = choices.filter((choice) => choice.id !== id)
  return was?.dir === dir ? rest : [...rest, { id, dir }]
}

// Нажали строку канала: уже выбран с любым направлением — снимает выбор, иначе выбирает «любое».
export function toggleChannel(choices: readonly Choice[], id: string): Choice[] {
  const had = choices.some((choice) => choice.id === id)
  return had
    ? choices.filter((choice) => choice.id !== id)
    : [...choices, { id, dir: 'any' as const }]
}

// Карта под фильтром. on — что-то выбрано; pass — узлы ярко: подходящие и выбранный знак (выбор сильнее фильтра);
// lit — у подходящих выбранные каналы, которые у них есть: их плашки горят; shown — сколько узлов подошло.
export interface FilterView {
  on: boolean
  pass: ReadonlySet<string>
  lit: ReadonlyMap<string, ReadonlySet<string>>
  shown: number
  total: number
}

export function filterView(
  map: XpmMap,
  choices: readonly Choice[],
  selected: string | null,
): FilterView {
  const lit = new Map<string, ReadonlySet<string>>()
  for (const node of map.nodes) {
    const got = choices.filter((choice) => hasChoice(node, choice))
    if (got.length > 0) lit.set(node.id, new Set(got.map(({ id }) => id)))
  }
  const pass = new Set(lit.keys())
  if (selected !== null) pass.add(selected)
  return { on: choices.length > 0, pass, lit, shown: lit.size, total: map.nodes.length }
}

// Линия ярко, если у неё конец ярко: вход и выход подходящего узла видны.
export const lineLit = (view: FilterView, from: string, to: string) =>
  view.pass.has(from) || view.pass.has(to)

// Выбор — вид, а не правка: в журнал не идёт, у каждой карты свой. Живёт, пока открыта вкладка: смену вида, масштаб и
// уход с карты переживает.
const memory = new Map<string, readonly Choice[]>()

export const readChoices = (place: string): Choice[] => [...(memory.get(place) ?? [])]

export function writeChoices(place: string, choices: readonly Choice[]) {
  if (choices.length === 0) memory.delete(place)
  else
    memory.set(
      place,
      choices.map(({ id, dir }) => ({ id, dir })),
    )
}
