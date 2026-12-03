import type { XpmMap } from '../model/schema'

// Адрес панели элемента по адресу общего контекста — «вид-id»; у карты целиком и подготовки панели нет — null.
export function addressOf(ref: string): string | null {
  const [, kind, id] = /^xpm:(point|trigger|event|lane):[^/]+\/(.+)$/.exec(ref) ?? []
  return kind && id ? `${kind}-${id}` : null
}

// Имя элемента по адресу: знак или дорожка на карте; элемента нет — его номер из адреса; карта целиком — имя карты.
export function refName(content: XpmMap, ref: string): string {
  const [, kind, id = ''] = /^xpm:([a-z]+):[^/]+\/(.+)$/.exec(ref) ?? []
  if (kind === 'lane') return content.lanes.find((lane) => lane.id === id)?.name ?? id
  if (kind === undefined) return content.map.name
  return content.nodes.find((node) => node.type === kind && node.id === id)?.name ?? id
}
