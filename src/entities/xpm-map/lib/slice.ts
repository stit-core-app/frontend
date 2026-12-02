import type { XpmMap } from '../model/schema'

// Как знак того же столбца связан с выбранным. sync — взаимодействие без задержки, встреча; pass — без задержки,
// передача from → to; mark — веха и точка of, по итогу которой событие наступает; parallel — первые знаки веток одного
// предшественника after; or — ветки триггера after: выбор, а не одновременность; flow — связаны линией по порядку;
// none — связи нет, порядок не задан.
export type SliceLink =
  | { how: 'sync' }
  | { how: 'pass'; from: string; to: string }
  | { how: 'mark'; of: string }
  | { how: 'parallel'; after: string }
  | { how: 'or'; after: string }
  | { how: 'flow'; from: string; to: string }
  | { how: 'none' }

export function sliceLink(map: XpmMap, a: string, b: string): SliceLink {
  const links = map.links ?? []
  const pair = ({ from, to }: { from: string; to: string }) =>
    (from === a && to === b) || (from === b && to === a)
  const now = links.find(
    (link) => link.type === 'взаимодействие' && !link.delay?.time && pair(link),
  )
  if (now) {
    return now.direction === 'синхронное'
      ? { how: 'sync' }
      : { how: 'pass', from: now.from, to: now.to }
  }
  const node = (id: string) => map.nodes.find((item) => item.id === id)
  if (node(a)?.type === 'event' && node(a)?.attach === b) return { how: 'mark', of: b }
  if (node(b)?.type === 'event' && node(b)?.attach === a) return { how: 'mark', of: a }
  const before = (id: string) =>
    links
      .filter(({ type, back, to }) => type === 'ток' && !back && to === id)
      .map(({ from }) => from)
  const both = before(a).filter((id) => before(b).includes(id))
  const fork = both.find((id) => node(id)?.type !== 'trigger')
  if (fork !== undefined) return { how: 'parallel', after: fork }
  if (both[0] !== undefined) return { how: 'or', after: both[0] }
  const any = links.find(pair)
  return any ? { how: 'flow', from: any.from, to: any.to } : { how: 'none' }
}

// Фоновые точки коридора — те, куда ток идёт из его события: их время — весь коридор, а не столбец.
export interface Background {
  id: string
  from: string
  // Конца у коридора нет — фон идёт до конца карты.
  to: string | null
  event: string
  points: string[]
  // Событие по расписанию — период из его кода: «каждый день в 9:00».
  period: string
}

export function backgrounds(map: XpmMap): Background[] {
  const links = map.links ?? []
  const node = (id: string) => map.nodes.find((item) => item.id === id)
  return (map.corridors ?? []).map(({ id, from, to, event }) => {
    const source = node(event)
    const timed = source?.source?.trim().toLowerCase() === 'расписание'
    return {
      id,
      from,
      to: to !== undefined && node(to) ? to : null,
      event,
      points: links
        .filter((link) => link.type === 'ток' && !link.back && link.from === event)
        .map((link) => link.to),
      period: timed ? (source?.code?.trim() ?? '') : '',
    }
  })
}
