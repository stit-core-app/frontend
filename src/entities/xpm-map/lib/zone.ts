import type { XpmLane, XpmMap, XpmNode, XpmZone } from '../model/schema'

// Вид зоны в адресе вида элемента и в реестре: серая зона — понимание мутное, белое пятно — понимания нет.
export type ZoneKind = 'zone' | 'blank'

export interface MapZone {
  zone: XpmZone
  kind: ZoneKind
  // Место по ходу карты, с 1, и сколько зон всего: «Зона 2 из 3».
  position: number
  count: number
}

export const zoneKind = (zone: XpmZone): ZoneKind =>
  zone.kind === 'белое пятно' ? 'blank' : 'zone'

const zonesOf = (map: XpmMap) => map.zones ?? []

// Зона по адресу «zone-id»; порядок зон — по ходу карты, как в её данных.
export function zoneAt(map: XpmMap, address: string): MapZone | null {
  const [, id] = /^zone-(.+)$/.exec(address) ?? []
  const zones = zonesOf(map)
  const index = zones.findIndex((zone) => zone.id === id)
  const zone = zones[index]
  return zone ? { zone, kind: zoneKind(zone), position: index + 1, count: zones.length } : null
}

// Следующая зона по ходу карты, после последней — первая; другой зоны нет — её нет.
export function nextZone(map: XpmMap, id: string): XpmZone | undefined {
  const zones = zonesOf(map)
  const index = zones.findIndex((zone) => zone.id === id)
  const next = zones[(index + 1) % zones.length]
  return next && next.id !== id ? next : undefined
}

// Участок зоны: первый и последний узлы; один и тот же узел — зона у него. Узла на карте нет — его id.
export type ZoneSpan =
  | { kind: 'point'; point: XpmNode | string }
  | { kind: 'span'; from: XpmNode | string; to: XpmNode | string }

export function zoneSpan(zone: XpmZone, map: XpmMap): ZoneSpan {
  const node = (id: string) => map.nodes.find((item) => item.id === id) ?? id
  if (zone.from === zone.to) return { kind: 'point', point: node(zone.from) }
  return { kind: 'span', from: node(zone.from), to: node(zone.to) }
}

// Дорожки зоны — в порядке карты сверху вниз; дорожки, которой нет на карте, нет и здесь.
export function zoneLanes(zone: XpmZone, map: XpmMap): XpmLane[] {
  const ids = new Set(zone.lanes ?? [])
  return map.lanes.filter((lane) => ids.has(lane.id))
}
