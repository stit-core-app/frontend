import type { XpmCorridor, XpmMap, XpmNode } from '../model/schema'

// Коридор и его события: начало, конец и событие внутри. События нет на карте — его нет и здесь.
export interface MapCorridor {
  corridor: XpmCorridor
  from: XpmNode | undefined
  to: XpmNode | undefined
  event: XpmNode | undefined
}

// Коридор по адресу «corridor-id»; коридора нет — null.
export function corridorAt(map: XpmMap, address: string): MapCorridor | null {
  const [, id] = /^corridor-(.+)$/.exec(address) ?? []
  const corridor = map.corridors?.find((item) => item.id === id)
  if (!corridor) return null
  const node = (ref: string | undefined) =>
    ref === undefined ? undefined : map.nodes.find((item) => item.id === ref)
  return {
    corridor,
    from: node(corridor.from),
    to: node(corridor.to),
    event: node(corridor.event),
  }
}
