import type { XpmNode } from '@/entities/xpm-map'
import type { Model } from './model'

// Каналы точки, которые горят при выборе: по входу и по выходу.
export interface ChannelMarks {
  in: ReadonlySet<string>
  out: ReadonlySet<string>
}

type Side = 'in' | 'out'

const channelsOf = (items: XpmNode['in']) =>
  new Set(
    (items ?? []).flatMap((item) =>
      typeof item === 'string' || !item.channel ? [] : [item.channel],
    ),
  )

const both = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  new Set([...a].filter((id) => b.has(id)))

interface Ends {
  in: Set<string>
  out: Set<string>
  own: Set<string>
}

const endsOf = (node: XpmNode): Ends => ({
  in: channelsOf(node.in),
  out: channelsOf(node.out),
  own: new Set(node.channels ?? []),
})

// Каналы передачи по линии A → B: выход A, общий со входом B, а если общих нет — каналы выхода A и входа B, которые есть
// у обеих точек.
function passed(a: Ends, b: Ends): Set<string> {
  const common = both(a.out, b.in)
  return common.size > 0 ? common : both(both(new Set([...a.out, ...b.in]), a.own), b.own)
}

// Подсветка каналов при выборе точки: у неё горят каналы её «Входа» и «Выхода», у соседей по линиям — каналы передачи.
// Выбрана не точка — ничего не горит.
export function channelMarks(model: Model, selected: string | null): Map<string, ChannelMarks> {
  const marks = new Map<string, { in: Set<string>; out: Set<string> }>()
  const point = (id: string) => {
    const node = model.nodes.get(id)
    return node?.type === 'point' ? node : undefined
  }
  const chosen = selected === null ? undefined : point(selected)
  if (!chosen) return marks
  const add = (id: string, side: Side, channels: ReadonlySet<string>) => {
    const entry = marks.get(id) ?? { in: new Set<string>(), out: new Set<string>() }
    for (const channel of channels) entry[side].add(channel)
    marks.set(id, entry)
  }
  const self = endsOf(chosen)
  add(chosen.id, 'in', self.in)
  add(chosen.id, 'out', self.out)
  for (const { from, to } of model.links) {
    const other = from === chosen.id ? point(to) : to === chosen.id ? point(from) : undefined
    if (!other || other.id === chosen.id) continue
    if (to === chosen.id) {
      const channels = passed(endsOf(other), self)
      add(other.id, 'out', channels)
      add(chosen.id, 'in', channels)
    } else {
      const channels = passed(self, endsOf(other))
      add(chosen.id, 'out', channels)
      add(other.id, 'in', channels)
    }
  }
  for (const [id, { in: ins, out }] of marks) if (ins.size + out.size === 0) marks.delete(id)
  return marks
}

// Каналы «Входа» и «Выхода» точки, которых нет среди её каналов: при выборе они встают временными плашками, и подпись
// держит место под них заранее.
export function spareChannels(node: XpmNode): string[] {
  if (node.type !== 'point') return []
  const own = new Set(node.channels ?? [])
  return [...new Set([...channelsOf(node.in), ...channelsOf(node.out)])].filter(
    (id) => !own.has(id),
  )
}
