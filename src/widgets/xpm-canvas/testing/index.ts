// Опора тестов холста: маленькие карты и размеры текстов.
import { type XpmMap, XpmMapSchema } from '@/entities/xpm-map'
import { type Box, type Size, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import { loadJob } from '../lib/layout-fallback'

// Холст без воркера раскладывает карту запасным путём, а его код грузится отдельно: здесь — заранее, и в тестах
// раскладка встаёт сразу после отрисовки.
await loadJob()

type Extra = Record<string, unknown>

export const lane = (id: string, more: Extra = {}) => ({
  id,
  name: `Роль ${id}`,
  kind: 'агент',
  ...more,
})
export const point = (id: string, laneId = 'a', more: Extra = {}) => ({
  id,
  type: 'point',
  lane: laneId,
  name: `Точка ${id}`,
  ...more,
})
export const event = (id: string, laneId = 'a', more: Extra = {}) => ({
  ...point(id, laneId, more),
  type: 'event',
})
export const trigger = (id: string, laneId = 'a', more: Extra = {}) => ({
  ...point(id, laneId, more),
  type: 'trigger',
})
export const flow = (from: string, to: string, more: Extra = {}) => ({
  from,
  to,
  type: 'ток',
  ...more,
})
export const touch = (from: string, to: string, more: Extra = {}) => ({
  from,
  to,
  type: 'взаимодействие',
  ...more,
})

export function makeMap(parts: Extra): XpmMap {
  return XpmMapSchema.parse({
    xpm: 4,
    map: { name: 'Карта', modality: 'как есть', status: 'draft' },
    lanes: [lane('a'), lane('b'), lane('c')],
    ...parts,
  })
}

const SIZES: Record<string, Size> = {
  label: [6, 1.5],
  brief: [4, 1.25],
  question: [12, 4],
  joint: [3, 0.6],
  line: [3, 0.75],
  channel: [2, 0.75],
  delay: [4, 1.5],
  wait: [2, 0.75],
  stage: [6, 1.375],
  row: [2, 0.5],
  lane: [4, 0.5],
  corridor: [5, 0.75],
  zone: [6, 1.5],
  strip: [5, 0.75],
  unknown: [1, 2.5],
}

// Размер текста — один на вид; ключ — sizeKey раскладки.
export function sizeOf(key: string, sizes: Record<string, Size> = {}): Size {
  const kind = key.split(/[-:]/)[0] ?? ''
  const size = sizes[key] ?? sizes[kind] ?? SIZES[kind]
  if (!size) throw new Error(`нет размера ${key}`)
  return size
}

const crosses = (a: Box, b: Box) =>
  a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6

// Какие подписи карты легли друг на друга или на знак: вид и ключ обеих.
export function overlaps(layout: MapLayout): string[] {
  const signs = layout.nodes.map(({ node, x, y }): [string, Box] => {
    const half = node.type === 'trigger' ? 0.85 : node.type === 'event' ? 0.6 : 0.5
    return [`знак ${node.id}`, [x - half, y - half, x + half, y + half]]
  })
  const texts = layout.texts.map((text): [string, Box] => [`${text.kind} ${text.key}`, text.box])
  return texts.flatMap(([name, box], index) =>
    [...signs, ...texts.slice(index + 1)]
      .filter(([, other]) => crosses(box, other))
      .map(([other]) => `${name} × ${other}`),
  )
}

// Браузер теста текст не раскладывает: размеры текстов замера — те же, что у тестов раскладки, подпись узла —
// по одной строке. seen — у кого спросили размер: тест видит, каким был элемент в этот миг.
export function stubTextSizes(sizes: Record<string, Size> = {}, seen?: (element: Element) => void) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    seen?.(this)
    const key = this instanceof HTMLElement ? this.dataset.size : undefined
    const [width, height] = key === undefined ? [0, 0] : sizeOf(key, sizes)
    return new DOMRect(0, 0, width * UNIT, height * UNIT)
  })
}
