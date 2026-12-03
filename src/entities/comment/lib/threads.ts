import type { MapComments, Thread } from '../model/schema'

export const isOpen = (thread: Thread): thread is Extract<Thread, { state: 'открыт' }> =>
  thread.state === 'открыт'

// Порядок API: сначала открытые, потом решённые, внутри — по номеру.
export function inOrder(threads: readonly Thread[]): Thread[] {
  return [...threads].sort((a, b) => (isOpen(a) === isOpen(b) ? a.id - b.id : isOpen(a) ? -1 : 1))
}

// Ветки элемента в порядке API.
export const threadsAt = (threads: readonly Thread[], ref: string) =>
  inOrder(threads.filter((thread) => thread.ref === ref))

export const openCount = (threads: readonly Thread[]) => threads.filter(isOpen).length

// Список карты после записи одной ветки: ветка встаёт на своё место, числа считаются заново — список без отбора.
export function withThread(list: MapComments, next: Thread): MapComments {
  return recount(list, [...list.threads.filter(({ id }) => id !== next.id), next])
}

export function withoutThread(list: MapComments, id: number): MapComments {
  return recount(
    list,
    list.threads.filter((thread) => thread.id !== id),
  )
}

function recount(list: MapComments, threads: Thread[]): MapComments {
  const open = openCount(threads)
  return {
    ...list,
    counts: { open, resolved: threads.length - open },
    threads: inOrder(threads),
  }
}

const DAY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })

// Когда записано — «3 декабря в 14:05», по часам этого устройства; время не разобрать — строкой, как пришло.
export function commentTime(at: string): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return at
  return `${DAY.format(date)} в ${TIME.format(date)}`
}
