import type { MapComments, Thread } from '../model/schema'
import {
  commentTime,
  inOrder,
  isOpen,
  openCount,
  threadsAt,
  withoutThread,
  withThread,
} from './threads'

const thread = (id: number, state: Thread['state'], ref = 'xpm:point:m/1'): Thread => {
  const posts: Thread['posts'] = [
    { by: 'агент', at: '2026-12-03T09:00:00+03:00', text: `ветка ${id}` },
  ]
  const base = { id, ref, posts, replies: 0, element_removed: false }
  return state === 'открыт'
    ? { ...base, state }
    : { ...base, state, resolved: { by: 'Я', at: '2026-12-03T10:00:00+03:00' } }
}

const LIST: MapComments = {
  map: 'm',
  counts: { open: 2, resolved: 1 },
  threads: [thread(1, 'открыт'), thread(4, 'открыт', 'xpm:lane:m/p'), thread(2, 'решён')],
}

describe('порядок и числа веток', () => {
  it('сначала открытые, потом решённые, внутри — по номеру', () => {
    const ids = inOrder([
      thread(5, 'решён'),
      thread(3, 'открыт'),
      thread(1, 'решён'),
      thread(2, 'открыт'),
    ]).map(({ id }) => id)
    expect(ids).toEqual([2, 3, 1, 5])
  })

  it('ветки элемента — только его адреса', () => {
    expect(threadsAt(LIST.threads, 'xpm:point:m/1').map(({ id }) => id)).toEqual([1, 2])
    expect(threadsAt(LIST.threads, 'xpm:point:m/9')).toEqual([])
  })

  it('открытые считаются по состоянию', () => {
    expect(isOpen(thread(1, 'открыт'))).toBe(true)
    expect(isOpen(thread(1, 'решён'))).toBe(false)
    expect(openCount(LIST.threads)).toBe(2)
  })
})

describe('список после записи', () => {
  it('новая ветка встаёт по порядку, числа — заново', () => {
    const next = withThread(LIST, thread(7, 'открыт'))
    expect(next.threads.map(({ id }) => id)).toEqual([1, 4, 7, 2])
    expect(next.counts).toEqual({ open: 3, resolved: 1 })
  })

  it('записанная ветка заменяет прежнюю с тем же номером', () => {
    const next = withThread(LIST, thread(1, 'решён'))
    expect(next.threads.map(({ id }) => id)).toEqual([4, 1, 2])
    expect(next.counts).toEqual({ open: 1, resolved: 2 })
  })

  it('удалённая уходит из списка и чисел', () => {
    const next = withoutThread(LIST, 2)
    expect(next.threads.map(({ id }) => id)).toEqual([1, 4])
    expect(next.counts).toEqual({ open: 2, resolved: 0 })
  })
})

describe('commentTime', () => {
  it('день, месяц словом и время по часам устройства', () => {
    expect(commentTime(new Date(2026, 11, 3, 14, 5).toISOString())).toBe('3 декабря в 14:05')
  })

  it('время не разобрать — строкой, как пришло', () => {
    expect(commentTime('вчера')).toBe('вчера')
  })
})
