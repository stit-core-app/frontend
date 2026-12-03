import type { ReactNode } from 'react'
import { half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import './map-near.css'

// Кнопки у выбранного знака: над ним, едут вместе с картой, размер у них экранный — как у сообщения у знака.
export function NearSign({
  layout,
  node,
  children,
}: {
  layout: MapLayout
  node: string
  children: ReactNode
}) {
  const place = layout.nodes.find((item) => item.node.id === node)
  if (!place) return null
  const side = half(place.node)
  return (
    <div
      className="xpm-near"
      style={{ left: (place.x - side) * UNIT, top: (place.y - side) * UNIT }}
    >
      <div className="xpm-near-bar">{children}</div>
    </div>
  )
}
