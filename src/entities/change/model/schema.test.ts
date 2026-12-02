import { ApiError } from '@/shared/api'
import { ChangeResultSchema, failureOf } from './schema'

describe('ответ на правку', () => {
  it('номер, версия, статус и элементы правки; у правки человека статуса нет', () => {
    const data = {
      n: 8,
      version: 8,
      state: null,
      items: [{ ref: 'xpm:point:m/18', op: 'добавление', after: { id: '18' } }],
    }

    expect(ChangeResultSchema.parse({ data }).data).toEqual(data)
    expect(() =>
      ChangeResultSchema.parse({ data: { ...data, items: [{ ref: 'x', op: 'правка' }] } }),
    ).toThrow()
    expect(() => ChangeResultSchema.parse({ data: { ...data, n: 0 } })).toThrow()
  })
})

describe('почему правка не записана', () => {
  it.each([
    [409, 'STALE_VERSION', 'stale'],
    [409, 'ELEMENT_LOCKED', 'locked'],
    [409, 'FILES_CHANGED', 'files'],
    [409, 'READ_ONLY', 'refused'],
    [409, undefined, 'refused'],
    [422, 'REFERENCE_BROKEN', 'refused'],
    [500, undefined, 'failed'],
    [404, 'NOT_FOUND', 'failed'],
  ])('%i %s — %s', (status, code, failure) => {
    expect(failureOf(new ApiError(status, '/x', code))).toBe(failure)
  })

  it('нет связи — причина неизвестна', () => {
    expect(failureOf(new TypeError('Failed to fetch'))).toBe('failed')
  })
})
