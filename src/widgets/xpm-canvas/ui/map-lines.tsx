import { ARROW, ARROW_HALF, GAP, half, UNIT } from '../lib/geometry'
import type { Line, MapLayout } from '../lib/layout'
import { dashArray, linePaths, roundedPath } from '../lib/paths'

// Всё, что на карте без текста: зоны, коридоры, линии, ножки вех, «шляпки» и стрелки границ.
export function MapLines({ layout }: { layout: MapLayout }) {
  const { width, height } = layout
  return (
    <svg
      className="xpm-lines"
      width={width * UNIT}
      height={height * UNIT}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {layout.zones.map(({ id, unknown, box: [left, top, right, bottom] }) => (
        <rect
          key={id}
          className={unknown ? 'xpm-unknown-zone' : 'xpm-gray-zone'}
          x={left}
          y={top}
          width={right - left}
          height={bottom - top}
        />
      ))}
      {layout.corridors.map((corridor) => (
        <path key={corridor.id} className="xpm-corridor" d={corridorPath(corridor)} />
      ))}
      {layout.lines.map((line) => (
        <MapLine key={line.wire.n} line={line} />
      ))}
      {layout.legs.map((leg) => {
        const path = roundedPath(leg)
        return <path key={path} className="xpm-line xpm-dots" d={path} />
      })}
      {layout.nodes.map(({ node: { id, optional }, x, y }) =>
        optional ? (
          <path
            key={id}
            className="xpm-line"
            d={`M${x - 0.74} ${y}A0.74 0.74 0 0 1 ${x + 0.74} ${y}`}
          />
        ) : null,
      )}
      {layout.nodes.map(({ node, x, y }) => {
        if (!node.edge) return null
        const from = node.edge === 'начало' ? x - half(node) - 1.75 : x + half(node) + GAP
        const base = from + 1
        return (
          <g key={node.id}>
            <path className="xpm-line" d={`M${from} ${y}H${base}`} />
            <path
              className="xpm-arrow"
              d={`M${base + ARROW} ${y}L${base} ${y + ARROW_HALF}L${base} ${y - ARROW_HALF}Z`}
            />
          </g>
        )
      })}
    </svg>
  )
}

// Ток — сплошной или штриховой линией, взаимодействие — точками.
export function MapLine({ line }: { line: Line }) {
  const { parts, arrow } = linePaths(line)
  const { kind, dashed } = line.wire
  return (
    <g>
      {parts.map((part) => {
        const path = roundedPath(part)
        return (
          <path
            key={path}
            className={kind === 'flow' ? 'xpm-line' : 'xpm-line xpm-dots'}
            d={path}
            strokeDasharray={kind === 'flow' && dashed ? dashArray(part) : undefined}
          />
        )
      })}
      {arrow && <path className="xpm-arrow" d={arrow} />}
    </g>
  )
}

// Полоса коридора; у открытого правый край — острием.
function corridorPath({ x0, x1, y, open }: MapLayout['corridors'][number]): string {
  const end = open ? `L${x1 + 0.5} ${y}L${x1} ${y + 0.25}` : `V${y + 0.25}`
  return `M${x0} ${y - 0.25}H${x1}${end}H${x0}Z`
}
