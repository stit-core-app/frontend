import { type MouseEvent, useId } from 'react'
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

// Полосы нажатия линий: над линиями и под знаками — знак выигрывает у линии. Длинная линия лежит ниже короткой: где
// линии идут одним путём, нажимается короткая.
export function MapHits({ layout, onSelect }: { layout: MapLayout; onSelect: Select }) {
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
      {lines.map((line) => (
        <path key={line.wire.n} data-line={lineId(line.wire)} d={roundedPath(line.points)} />
      ))}
    </svg>
  )
}

// Контур выбранной линии: две линии вдоль неё и её стрелки с зазором, середину вырезает маска.
export function MapPaths({
  layout,
  selected,
}: {
  layout: MapLayout
  selected: MapSelection | null
}) {
  const { width, height } = layout
  const prefix = useId()
  const chosen = selected?.kind === 'link' ? selected.id : null
  const lines = layout.lines.filter(({ wire }) => lineId(wire) === chosen)
  return (
    <svg
      className="xpm-paths"
      width={width * UNIT}
      height={height * UNIT}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {lines.map((line) => (
        <Contour
          key={line.wire.n}
          line={line}
          mask={`${prefix}-${line.wire.n}`}
          size={[width, height]}
          kind="selected"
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
