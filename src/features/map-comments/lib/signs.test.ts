import type { Thread } from '@/entities/comment'
import { signTalks } from './signs'

const thread = (id: number, ref: string, open = true, removed = false): Thread => {
  const posts: Thread['posts'] = [{ by: 'агент', at: '2026-12-03T05:00:00Z', text: 'Вопрос' }]
  const base = { id, ref, posts, replies: 0, element_removed: removed }
  return open
    ? { ...base, state: 'открыт' }
    : { ...base, state: 'решён', resolved: { by: 'Я', at: '2026-12-03T06:00:00Z' } }
}

describe('signTalks', () => {
  it('открытые ветки по знакам: число и первая по номеру', () => {
    const talks = signTalks([
      thread(4, 'xpm:point:clinic/3'),
      thread(2, 'xpm:point:clinic/3'),
      thread(5, 'xpm:trigger:clinic/Т-1'),
      thread(6, 'xpm:event:clinic/С1'),
    ])

    expect(talks.get('3')).toEqual({ count: 2, ref: 'xpm:point:clinic/3', first: 2 })
    expect(talks.get('Т-1')).toEqual({ count: 1, ref: 'xpm:trigger:clinic/Т-1', first: 5 })
    expect(talks.get('С1')?.count).toBe(1)
  })

  it('решённые, ветки удалённого элемента, дорожки и карта целиком — без отметки', () => {
    const talks = signTalks([
      thread(1, 'xpm:point:clinic/3', false),
      thread(2, 'xpm:point:clinic/5.1', true, true),
      thread(3, 'xpm:lane:clinic/patient'),
      thread(4, 'xpm:map:clinic'),
    ])

    expect([...talks.keys()]).toEqual([])
  })
})
