import { ApiError } from '@/shared/api'
import { commentFailureOf, MapCommentsResponseSchema, ThreadSchema } from './schema'

const THREAD = {
  id: 3,
  ref: 'xpm:point:clinic/2',
  field: 'name',
  state: 'решён',
  resolved: { by: 'Аналитик', at: '2026-12-03T10:00:00+03:00' },
  posts: [
    { by: 'агент', at: '2026-12-03T09:00:00+03:00', text: 'Это точка или канал?' },
    { by: 'Аналитик', at: '2026-12-03T09:30:00+03:00', text: 'Точка' },
  ],
  replies: 1,
  element_removed: false,
}

describe('ThreadSchema', () => {
  it('ветка по контракту: поле и решение — по желанию', () => {
    expect(ThreadSchema.parse(THREAD)).toEqual(THREAD)
    const { field: _field, resolved: _resolved, ...whole } = THREAD
    expect(ThreadSchema.parse({ ...whole, state: 'открыт' })).toEqual({ ...whole, state: 'открыт' })
  })

  it('номер с 1, хотя бы одна запись, состояние словом', () => {
    expect(ThreadSchema.safeParse({ ...THREAD, id: 0 }).success).toBe(false)
    expect(ThreadSchema.safeParse({ ...THREAD, posts: [] }).success).toBe(false)
    expect(ThreadSchema.safeParse({ ...THREAD, state: 'resolved' }).success).toBe(false)
    expect(ThreadSchema.safeParse({ ...THREAD, ref: '' }).success).toBe(false)
    expect(ThreadSchema.safeParse({ ...THREAD, field: '' }).success).toBe(false)
    expect(ThreadSchema.safeParse({ ...THREAD, replies: -1 }).success).toBe(false)
  })
})

describe('MapCommentsResponseSchema', () => {
  it('ветки карты в конверте data с числами по карте', () => {
    const body = { data: { map: 'clinic', counts: { open: 0, resolved: 1 }, threads: [THREAD] } }
    expect(MapCommentsResponseSchema.parse(body).data.threads).toHaveLength(1)
    expect(
      MapCommentsResponseSchema.safeParse({
        data: { ...body.data, counts: { open: -1, resolved: 0 } },
      }).success,
    ).toBe(false)
  })
})

describe('commentFailureOf', () => {
  it.each([
    ['EXCHANGE_MAP_VIEW_STALE', 'reloaded'],
    ['COMMENT_NOT_FOUND', 'gone'],
    ['COMMENT_RESTORE_UNAVAILABLE', 'restore-unavailable'],
    ['COMMENT_ALREADY_RESOLVED', 'same'],
    ['COMMENT_NOT_RESOLVED', 'same'],
    ['EXCHANGE_MAP_READ_ONLY', 'failed'],
    ['EXCHANGE_NO_SIGNATURE', 'failed'],
  ])('%s — %s', (code, failure) => {
    expect(commentFailureOf(new ApiError(409, '/x', { code }))).toBe(failure)
  })

  it('без кода и не ответ сервера — failed', () => {
    expect(commentFailureOf(new ApiError(500, '/x'))).toBe('failed')
    expect(commentFailureOf(new TypeError('Failed to fetch'))).toBe('failed')
  })
})
