import { type MouseEvent, type PointerEvent, useId } from 'react'
import { UNIT } from '../lib/geometry'
import type { Line, MapLayout } from '../lib/layout'
import { linePaths, roundedPath } from '../lib/paths'
import { lineId, type MapSelection, type Select } from '../model/selection'
import './map-paths.css'

const lengthOf = ({ points }: Line) =>
  points.slice(1).reduce((sum, [x, y], index) => {
    const [px = x, py = y] = points[index] ?? []
    return sum + Math.hypot(x - px, y - py)
  }, 0)

// Нажатие по полосе или подписи линии выбирает линию. Окно карты считает пустым местом всё, кроме знаков, и сняло бы
// выбор, поэтому нажатие дальше окна не идёт.
export function pickLine(event: MouseEvent<Element>, onSelect: Select) {
  const { target } = event
  const id =
    target instanceof Element ? target.closest('[data-line]')?.getAttribute('data-line') : null
  if (!id) return
  event.stopPropagation()
  onSelect({ kind: 'link', id })
}

// Наведение указателем: что под ним или null, когда он ушёл. Касание пути не подсвечивает.
export type Point = (event: PointerEvent<Element>, hot: Hot | null) => void

// Полосы нажатия линий: над линиями и под знаками — знак выигрывает у линии. Длинная линия лежит ниже короткой: где
// линии идут одним путём, нажимается короткая.
export function MapHits({
  layout,
  onSelect,
  onPoint,
}: {
  layout: MapLayout
  onSelect: Select
  onPoint: Point
}) {
  const { width, height } = layout
  const lines = layout.lines.toSorted((a, b) => lengthOf(b) - lengthOf(a))
  return (
    <svg
      className="xpm-hits"
      width={width * UNIT}
      height={height * UNIT}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      onClickCapture={(event) => pickLine(event, onSelect)}
    >
      {lines.map((line) => {
        const id = lineId(line.wire)
        return (
          <path
            key={line.wire.n}
            data-line={id}
            d={roundedPath(line.points)}
            onPointerEnter={(event) => onPoint(event, { kind: 'line', id })}
            onPointerLeave={(event) => onPoint(event, null)}
          />
        )
      })}
    </svg>
  )
}

// Что подсвечено путями: линия или знак под указателем или в фокусе с клавиатуры.
export interface Hot {
  kind: 'line' | 'node'
  id: string
}

// Линии, которые подсвечивает наведение: сама линия или все линии знака.
export function hotLines(layout: MapLayout, hot: Hot | null): Set<string> {
  if (!hot) return new Set()
  if (hot.kind === 'line') return new Set([hot.id])
  return new Set(
    layout.lines
      .filter(({ wire }) => wire.from === hot.id || wire.to === hot.id)
      .map(({ wire }) => lineId(wire)),
  )
}

// Концы линии под указателем — у них рамка наведения; у знака под указателем рамка своя.
export function hotEnds(layout: MapLayout, hot: Hot | null): Set<string> {
  if (hot?.kind === 'node') return new Set([hot.id])
  const line = hot && layout.lines.find(({ wire }) => lineId(wire) === hot.id)
  return new Set(line ? [line.wire.from, line.wire.to] : [])
}

// Контуры путей: у выбранной линии — контур выбора, у подсвеченных наведением — контур наведения. Контур — две линии
// вдоль линии и её стрелки с зазором, середину вырезает маска. Выбор сильнее наведения.
export function MapPaths({
  layout,
  selected,
  hot,
}: {
  layout: MapLayout
  selected: MapSelection | null
  hot: Hot | null
}) {
  const { width, height } = layout
  const prefix = useId()
  const chosen = selected?.kind === 'link' ? selected.id : null
  const lit = hotLines(layout, hot)
  const lines = layout.lines.flatMap((line): { line: Line; kind: 'selected' | 'hover' }[] => {
    const id = lineId(line.wire)
    if (id === chosen) return [{ line, kind: 'selected' as const }]
    return lit.has(id) ? [{ line, kind: 'hover' as const }] : []
  })
  return (
    <svg
      className="xpm-paths"
      width={width * UNIT}
      height={height * UNIT}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {lines.map(({ line, kind }) => (
        <Contour
          key={line.wire.n}
          line={line}
          mask={`${prefix}-${line.wire.n}`}
          size={[width, height]}
          kind={kind}
        />
      ))}
    </svg>
  )
}

function Contour({
  line,
  mask,
  size: [width, height],
  kind,
}: {
  line: Line
  mask: string
  size: readonly [number, number]
  kind: 'selected' | 'hover'
}) {
  const path = roundedPath(line.points)
  const { arrow } = linePaths(line)
  const area = { x: -2, y: -2, width: width + 4, height: height + 4 }
  return (
    <g className={`xpm-path xpm-path-${kind}`}>
      <mask id={mask} maskUnits="userSpaceOnUse" {...area}>
        <rect {...area} fill="white" />
        <path className="xpm-path-cut" d={path} />
        {arrow && <path className="xpm-path-cut xpm-path-tip" d={arrow} />}
      </mask>
      <g mask={`url(#${mask})`}>
        <path className="xpm-path-edge" d={path} />
        {arrow && <path className="xpm-path-edge xpm-path-tip" d={arrow} />}
      </g>
    </g>
  )
}
