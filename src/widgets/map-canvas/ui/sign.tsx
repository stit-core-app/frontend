import type { XpmNode } from '@/entities/xpm-map'
import { half, UNIT } from '../lib/geometry'

// Контур ромба лежит внутри его диагонали.
const STROKE_IN = 0.12 / Math.SQRT2

// Знак узла в своём квадрате: ключевая точка или ромб триггера и события; кольцо — ещё в работе.
export function Sign({ node }: { node: XpmNode }) {
  const side = half(node)
  const r = side - STROKE_IN
  const hollow = node.control === 'вне контроля'
  return (
    <svg
      width={2 * side * UNIT}
      height={2 * side * UNIT}
      viewBox={`${-side} ${-side} ${2 * side} ${2 * side}`}
      aria-hidden="true"
    >
      {node.type === 'point' ? (
        <circle className={hollow ? 'xpm-hollow' : 'xpm-solid'} r={hollow ? 0.44 : 0.5} />
      ) : (
        <path className="xpm-hollow" d={`M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`} />
      )}
      {node.wip && <circle className="xpm-ring" r={0.87} />}
    </svg>
  )
}
