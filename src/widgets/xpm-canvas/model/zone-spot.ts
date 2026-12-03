import type { Box } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { Rect } from './slice'

// Рамка места выбранной зоны — её прямоугольник на карте, в d.
export function zoneBox(layout: MapLayout, id: string): Box | null {
  return layout.zones.find((zone) => zone.id === id)?.box ?? null
}

// На сколько сдвинуть окно, чтобы место было видно целиком с полем margin: ровно на недостающее, а не влезает — к его
// началу. Место видно — окно стоит. view и spot — в px содержимого окна.
export function nudge(view: Rect, spot: Rect, margin: number): [number, number] {
  const axis = (from: number, to: number, start: number, end: number) => {
    if (end - start + 2 * margin > to - from || start - margin < from) return start - margin - from
    if (end + margin > to) return end + margin - to
    return 0
  }
  return [axis(view[0], view[2], spot[0], spot[2]), axis(view[1], view[3], spot[1], spot[3])]
}
