import { isOpen, type Thread } from '@/entities/comment'

// Открытые ветки у знака: сколько их и к какой вести — первой по номеру. Ветки линий уже стоят у знака, дорожки и
// карта целиком отметки на карте не получают.
export interface SignTalk {
  count: number
  ref: string
  first: number
}

const SIGN = /^xpm:(?:point|trigger|event):[^/]+\/(.+)$/

export function signTalks(threads: readonly Thread[]): Map<string, SignTalk> {
  const talks = new Map<string, SignTalk>()
  for (const thread of threads) {
    const [, id] = SIGN.exec(thread.ref) ?? []
    if (id === undefined || !isOpen(thread) || thread.element_removed) continue
    const known = talks.get(id)
    talks.set(
      id,
      known
        ? { ...known, count: known.count + 1, first: Math.min(known.first, thread.id) }
        : { count: 1, ref: thread.ref, first: thread.id },
    )
  }
  return talks
}
