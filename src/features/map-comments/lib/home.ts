import { elementRef, type MapElement, type XpmMap, type XpmNode } from '@/entities/xpm-map'

// Где живут комментарии элемента. at — у линии: её ветки стоят у знака, из которого она выходит, а если его на карте
// нет — у того, в который она приходит; своего адреса у линии нет.
export interface CommentHome {
  ref: string
  at?: { sign: XpmNode['type']; point: string }
}

export function commentHome(map: string, content: XpmMap, element: MapElement): CommentHome | null {
  if (element.kind === 'lane') return { ref: elementRef(map, 'lane', element.lane.id) }
  if (element.kind !== 'link') return { ref: elementRef(map, element.kind, element.node.id) }
  const { from, to } = element.link
  const node =
    content.nodes.find(({ id }) => id === from) ?? content.nodes.find(({ id }) => id === to)
  if (!node) return null
  return {
    ref: elementRef(map, node.type, node.id),
    at: { sign: node.type, point: node.name },
  }
}
