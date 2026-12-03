import type { XpmMap } from '@/entities/xpm-map'
import type { Size } from './geometry'
import type { Level, MapLayout } from './layout'
import { type Model, nodeOf } from './model'

// Раскладка без узлов карты: её передают воркеру и хранят, а узлы ставит модель той карты, для которой её берут.
export type PackedLayout = Omit<MapLayout, 'nodes'> & {
  nodes: { id: string; x: number; y: number; strip: number | null }[]
}

export const pack = ({ nodes, ...layout }: MapLayout): PackedLayout => ({
  ...layout,
  nodes: nodes.map(({ node, ...place }) => ({ id: node.id, ...place })),
})

export const unpack = ({ nodes, ...layout }: PackedLayout, model: Model): MapLayout => ({
  ...layout,
  nodes: nodes.map(({ id, ...place }) => ({ node: nodeOf(model, id), ...place })),
})

// Хеш последних карты и размеров: ключ другого вида — без второго прохода по всей карте.
let last: { map: XpmMap; sizes: ReadonlyMap<string, Size>; hash: string } | null = null

// Ключ раскладки: всё в карте, от чего зависят места и пути, размеры текстов и вид. Паспорт, легенда и ссылки на
// другие слои со статусом формулировки раскладку не меняют: в ключ они не входят, и их правка её не сбрасывает.
export function layoutKey(map: XpmMap, sizes: ReadonlyMap<string, Size>, level: Level): string {
  if (last?.map !== map || last.sizes !== sizes) {
    const { lanes, stages, channels, nodes, links, zones, corridors } = map
    const text = JSON.stringify(
      [lanes, stages, channels, nodes, links, zones, corridors, [...sizes]],
      (key, value: unknown) => (key === 'refs' ? undefined : value),
    )
    last = { map, sizes, hash: cyrb53(text).toString(36) }
  }
  return `${level}-${last.hash}`
}

// Хеш строки в 53 бита (cyrb53): на тысячи раскладок совпадение ключей невероятно.
function cyrb53(text: string): number {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 4294967296 * (2097151 & b) + (a >>> 0)
}

// Раскладки этой вкладки: смена вида и возврат к карте — без расчёта. Старые уходят первыми.
const LIMIT = 24
const memory = new Map<string, PackedLayout>()

// Раскладка, к которой обратились, — в конец очереди.
const refresh = (key: string, layout: PackedLayout) => {
  memory.delete(key)
  memory.set(key, layout)
}

export function remembered(key: string): PackedLayout | undefined {
  const layout = memory.get(key)
  if (layout) refresh(key, layout)
  return layout
}

export function remember(key: string, layout: PackedLayout) {
  refresh(key, layout)
  for (const old of memory.keys()) {
    if (memory.size <= LIMIT) break
    memory.delete(old)
  }
}
