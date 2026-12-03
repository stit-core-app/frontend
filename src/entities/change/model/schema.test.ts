import { ApiError } from '@/shared/api'
import { ChangeResultSchema, DecisionResultSchema, failureOf } from './schema'

describe('ответ на правку', () => {
  it('номер, версия, статус и элементы правки; у правки человека статус пустой или его нет', () => {
    const data = {
      n: 8,
      version: 8,
      state: null,
      items: [{ ref: 'xpm:point:m/18', op: 'добавление', after: { id: '18' } }],
    }
    const stateless = { n: data.n, version: data.version, items: data.items }

    expect(ChangeResultSchema.parse({ data }).data).toEqual(data)
    expect(ChangeResultSchema.parse({ data: stateless }).data).toEqual(stateless)
    expect(() =>
      ChangeResultSchema.parse({ data: { ...data, items: [{ ref: 'x', op: 'правка' }] } }),
    ).toThrow()
    expect(() => ChangeResultSchema.parse({ data: { ...data, n: 0 } })).toThrow()
  })

  it('столкновение: у элемента — место на карте сейчас и действующая правка; места нет — null', () => {
    const item = {
      ref: 'xpm:point:m/3',
      field: 'name',
      op: 'изменение',
      before: 'Звонок',
      after: 'Запись',
      current: 'Приём',
      change: { n: 8, by: 'Анна', at: '2026-12-03 00:40' },
    }
    const gone = { ...item, ref: 'xpm:point:m/4', current: null, change: null }
    const data = { n: 9, version: 9, state: 'столкновение', items: [item, gone] }

    expect(ChangeResultSchema.parse({ data }).data).toEqual(data)
    expect(() =>
      ChangeResultSchema.parse({ data: { ...data, items: [{ ...item, change: { n: 0 } }] } }),
    ).toThrow()
  })

  it('пустой список элементов сервер отдаёт как null — это пустой список', () => {
    expect(
      ChangeResultSchema.parse({ data: { n: 3, version: 3, state: null, items: null } }).data.items,
    ).toEqual([])
  })
})

describe('почему правку не записали', () => {
  it.each([
    [409, 'EXCHANGE_STALE_VERSION', 'stale'],
    [409, 'EXCHANGE_VERSION_AHEAD', 'stale'],
    [409, 'EXCHANGE_MAP_VIEW_STALE', 'reloaded'],
    [409, 'EXCHANGE_ELEMENT_LOCKED', 'locked'],
    [409, 'EXCHANGE_MAP_FILES_CHANGED', 'files'],
    [409, 'EXCHANGE_MAP_STABLE', 'stable'],
    [409, 'EXCHANGE_MAP_READ_ONLY', 'read-only'],
    [409, 'EXCHANGE_NO_SIGNATURE', 'signature'],
    [409, 'EXCHANGE_ID_TAKEN', 'id-taken'],
    [422, 'EXCHANGE_REFERENCE_BROKEN', 'reference'],
    [404, 'EXCHANGE_ELEMENT_NOT_FOUND', 'missing'],
    [404, 'EXCHANGE_MAP_NOT_FOUND', 'map-missing'],
    [422, 'EXCHANGE_CHANGE_INVALID', 'rejected'],
    [422, 'EXCHANGE_INVALID_RESULT', 'rejected'],
    [422, 'EXCHANGE_EDIT_CHECK_FAILED', 'check-failed'],
    [422, 'EXCHANGE_INVALID_MAP_FILES', 'files-invalid'],
    [409, 'EXCHANGE_ELEMENT_CHANGED', 'changed'],
    [409, 'EXCHANGE_UNDO_UNAVAILABLE', 'undo-unavailable'],
    [422, 'EXCHANGE_LINK_EXISTS', 'link-exists'],
    [422, 'EXCHANGE_NOTHING_CHANGED', 'nothing'],
    [403, 'EXCHANGE_AGENT_EDITS_DISABLED', 'forbidden'],
    [404, 'EXCHANGE_CHANGE_NOT_FOUND', 'change-missing'],
    [409, 'EXCHANGE_CHANGE_DECIDED', 'decided'],
    [409, 'EXCHANGE_CHANGE_NOT_PENDING', 'not-collision'],
    [409, 'EXCHANGE_CHANGE_NOT_COLLISION', 'not-collision'],
    [403, 'EXCHANGE_AGENT_CANNOT_DECIDE', 'forbidden'],
    [403, 'FORBIDDEN', 'forbidden'],
    [409, 'STALE_VERSION', 'failed'],
    [404, 'EXCHANGE_PROJECT_NOT_FOUND', 'failed'],
    [422, 'EXCHANGE_FORMAT_VERSION_MISMATCH', 'failed'],
    [422, 'VALIDATION_FAILED', 'failed'],
    [502, 'EXCHANGE_LAYER_UTILITY_FAILED', 'failed'],
    [503, 'EXCHANGE_STRATEGY_UNAVAILABLE', 'failed'],
    [409, undefined, 'failed'],
    [500, undefined, 'failed'],
  ])('%i %s — %s', (status, code, failure) => {
    expect(failureOf(new ApiError(status, '/x', { code }))).toBe(failure)
  })

  it('нет связи — причина неизвестна', () => {
    expect(failureOf(new TypeError('Failed to fetch'))).toBe('failed')
  })
})

describe('ответ на разбор столкновения', () => {
  it('правка разбора и разобранное столкновение — его номер и статус после разбора', () => {
    const data = {
      n: 10,
      version: 10,
      state: null,
      items: [{ ref: 'xpm:point:m/3', field: 'name', op: 'изменение', before: 'В', after: 'Б' }],
      decided: { n: 9, state: 'подтверждено' },
    }

    expect(DecisionResultSchema.parse({ data }).data).toEqual(data)
    expect(() =>
      DecisionResultSchema.parse({ data: { ...data, decided: { n: 9, state: 'принято' } } }),
    ).toThrow()
    expect(() => DecisionResultSchema.parse({ data: { ...data, decided: undefined } })).toThrow()
  })
})
