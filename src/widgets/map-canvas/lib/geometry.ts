import type { XpmNode } from '@/entities/xpm-map'
import { nth } from './access'

// Единица карты — d, диаметр ключевой точки; на 100 % это 32 px.
export const UNIT = 32
export const GAP = 0.25
export const CORNER = 0.5
export const ARROW = 0.5
export const ARROW_HALF = 0.225
// Высота «шляпки» над опциональной точкой: радиус дуги и половина её толщины.
export const HAT = 0.8
export const HAT_TOP = 0.86
// На сколько строка имени события в ряду вех поднята над осью его ромба.
export const NAME_UP = 0.375

export type Point = readonly [x: number, y: number]
export type Segment = readonly [from: Point, to: Point]
export type Box = readonly [left: number, top: number, right: number, bottom: number]
export type Size = readonly [width: number, height: number]

const NEAR = 1e-6

export const near = (a: number, b: number) => Math.abs(a - b) < NEAR

// Отрезки ломаной по порядку.
export const segments = (points: readonly Point[]): Segment[] =>
  points.slice(1).map((point, index) => [nth(points, index), point])

// От центра знака до его края.
export function half(node: XpmNode): number {
  if (node.type === 'trigger') return 0.85
  if (node.type === 'event') return 0.6
  return node.wip ? 0.9 : 0.5
}

// Отступ подписи от квадрата знака, в px: она справа под знаком, а у события в ряду вех — справа от него, имя
// вровень с осью ромба.
export function labelMargin(node: XpmNode, strip: boolean) {
  const side = half(node)
  return strip
    ? { marginTop: (side - NAME_UP) * UNIT, marginLeft: GAP * UNIT }
    : { marginTop: (side + GAP) * UNIT }
}

// Доли отрезка, между которыми он идёт внутри прямоугольника, или null.
export function clip([[x0, y0], [x1, y1]]: Segment, box: Box, pad = 0): Point | null {
  const [left, top, right, bottom] = box
  const sides: Point[] = [
    [x0 - x1, x0 - left + pad],
    [x1 - x0, right + pad - x0],
    [y0 - y1, y0 - top + pad],
    [y1 - y0, bottom + pad - y0],
  ]
  let from = 0
  let to = 1
  for (const [p, q] of sides) {
    if (Math.abs(p) < 1e-9) {
      if (q <= 0) return null
      continue
    }
    if (p < 0) from = Math.max(from, q / p)
    else to = Math.min(to, q / p)
    if (from >= to) return null
  }
  return [from, to]
}

export const hits = (segment: Segment, box: Box, pad = 0) => clip(segment, box, pad) !== null

export const overlaps = (a: Box, b: Box, pad = 0) =>
  a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad
