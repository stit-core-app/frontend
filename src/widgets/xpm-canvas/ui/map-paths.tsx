import { type PointerEvent, useId } from 'react'
import { useStore } from 'zustand'
import { t } from '@/shared/i18n'
import { UNIT } from '../lib/geometry'
import type { Line, MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { linePaths, roundedPath } from '../lib/paths'
import { lineTip } from '../lib/tips'
import { type Hot, type HoverStore, hotLines } from '../model/hover'
import { lineId, type MapSelection } from '../model/selection'
import './map-paths.css'

const lengthOf = ({ points }: Line) =>
  points.slice(1).reduce((sum, [x, y], index) => {
    const [px = x, py = y] = points[index] ?? []
    return sum + Math.hypot(x - px, y - py)
  }, 0)

// Наведение указателем: что под ним или null, когда он ушёл. Касание пути не подсвечивает.
export type Point = (event: PointerEvent<Element>, hot: Hot | null) => void

// Полосы нажатия линий: над линиями и под знаками — знак выигрывает у линии. Длинная линия лежит ниже короткой: где
// линии идут одним путём, нажимается короткая. Нажатие по полосе выбирает её линию в окне карты — по data-line.
// Подсказка вида линии — у указателя; у выбранной линии её нет: панель уже о ней.
export function MapHits({
  layout,
  model,
  chosen,
  onPoint,
}: {
  layout: MapLayout
  model: Model
  chosen: string | null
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
    >
      {lines.map((line) => {
        const id = lineId(line.wire)
        return (
          <path
            key={line.wire.n}
            data-line={id}
            data-tip={id === chosen ? undefined : t(lineTip(line.wire, model))}
            data-tip-at="pointer"
            d={roundedPath(line.points)}
            onPointerEnter={(event) => onPoint(event, { kind: 'line', id })}
            onPointerLeave={(event) => onPoint(event, null)}
          />
        )
      })}
    </svg>
  )
}

// Контуры путей: у выбранной линии — контур выбора, у подсвеченных наведением — контур наведения. Контур — две линии
// вдоль линии и её стрелки с зазором, середину вырезает маска. Выбор сильнее наведения.
export function MapPaths({
  layout,
  selected,
  hover,
}: {
  layout: MapLayout
  selected: MapSelection | null
  hover: HoverStore
}) {
  const hot = useStore(hover, (state) => state.hot)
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
