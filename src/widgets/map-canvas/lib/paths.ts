import { nth } from './access'
import { ARROW, ARROW_HALF, CORNER, clip, GAP, near, type Point, segments } from './geometry'
import type { Line } from './layout'

// Штрих и просвет штриховой линии, шаг точек — у точечной.
const DASH = 0.7
const DASH_GAP = 0.5

const num = (value: number) => String(Math.round(value * 10_000) / 10_000)
const at = ([x, y]: Point) => `${num(x)} ${num(y)}`
const length = ([x0, y0]: Point, [x1, y1]: Point) => Math.hypot(x1 - x0, y1 - y0)
const toward = (from: Point, to: Point, step: number): Point => {
  const share = step / length(from, to)
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
}

// Радиус скругления в точке: у прямого угла есть, у наклонного излома нет.
function corner(before: Point, point: Point, after: Point): number {
  const cos =
    (point[0] - before[0]) * (after[0] - point[0]) + (point[1] - before[1]) * (after[1] - point[1])
  if (!near(cos, 0)) return 0
  return Math.min(CORNER, length(before, point) / 2, length(point, after) / 2)
}

// Путь по точкам со скруглением прямых углов.
export function roundedPath(points: readonly Point[]): string {
  return points
    .map((point, index) => {
      const before = points[index - 1]
      const after = points[index + 1]
      if (!before) return `M${at(point)}`
      const radius = after ? corner(before, point, after) : 0
      if (!after || radius === 0) return `L${at(point)}`
      const turn =
        (point[0] - before[0]) * (after[1] - point[1]) -
        (point[1] - before[1]) * (after[0] - point[0])
      return (
        `L${at(toward(point, before, radius))}` +
        `A${num(radius)} ${num(radius)} 0 0 ${turn > 0 ? 1 : 0} ${at(toward(point, after, radius))}`
      )
    })
    .join('')
}

// Штрих, чуть растянутый, чтобы кусок линии начинался и кончался целым штрихом.
export function dashArray(points: readonly Point[]): string {
  const straight = segments(points).reduce((sum, [a, b]) => sum + length(a, b), 0)
  const rounded = points.reduce((sum, point, index) => {
    const before = points[index - 1]
    const after = points[index + 1]
    return before && after ? sum + (2 - Math.PI / 2) * corner(before, point, after) : sum
  }, 0)
  const whole = straight - rounded
  const gaps = Math.max(0, Math.round((whole - DASH) / (DASH + DASH_GAP)))
  const stretch = whole / (gaps * (DASH + DASH_GAP) + DASH)
  return `${num(DASH * stretch)} ${num(DASH_GAP * stretch)}`
}

// Куски линии до и после подписи и наконечник: линия кончается у его основания.
export function linePaths(line: Line): { parts: Point[][]; arrow: string } {
  const points = [...line.points]
  let arrow = ''
  if (line.arrow) {
    const tip = nth(points, -1)
    const base = toward(tip, nth(points, -2), ARROW)
    const dx = ((tip[0] - base[0]) / ARROW) * ARROW_HALF
    const dy = ((tip[1] - base[1]) / ARROW) * ARROW_HALF
    points[points.length - 1] = base
    arrow = `M${at(tip)}L${at([base[0] - dy, base[1] + dx])}L${at([base[0] + dy, base[1] - dx])}Z`
  }
  if (!line.gap) return { parts: [points], arrow }
  const { segment, box } = line.gap
  const from = nth(points, segment)
  const to = nth(points, segment + 1)
  const inside = clip([from, to], box)
  if (!inside) return { parts: [points], arrow }
  const whole = length(from, to)
  const air = near(from[1], to[1]) ? GAP : 0.1
  const start = inside[0] * whole - air
  const end = inside[1] * whole + air
  const after = [toward(from, to, end), ...points.slice(segment + 1)]
  // подпись ветки стоит у самого знака: куска до неё нет
  if (segment === 0 && start <= 0.3) return { parts: [after], arrow }
  return { parts: [[...points.slice(0, segment + 1), toward(from, to, start)], after], arrow }
}
