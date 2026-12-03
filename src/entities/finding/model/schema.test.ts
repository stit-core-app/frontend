import { ApiError } from '@/shared/api'
import { FindingSchema, findingFailureOf, MapFindingsResponseSchema } from './schema'

const AUDIT = {
  kind: 'audit',
  code: 'XPM-A12',
  ref: 'xpm:point:clinic/3',
  field: 'name',
  audit: 'xpm-audit',
  lens: 'point-cut',
  severity: 'предупреждение',
  title: 'Точка названа каналом',
  risk: 'Спорят о телефоне',
  suggestion: 'Назовите шаг делом пациента',
  evidence: 'Слова регистратуры',
  at: '2026-12-03T01:40:00+03:00',
  state: 'принята',
  decided: { by: 'Аналитик', at: '2026-12-03T01:55:00Z', why: 'Так назвал владелец' },
  closing: 'answer',
}

const CHECK = {
  kind: 'check',
  code: 'XPM-C02',
  ref: 'xpm:point:clinic/5',
  audit: 'xpm.py',
  lens: 'check',
  severity: 'ошибка',
  title: 'XPM-C02 точка 5: нет выхода',
  at: '2026-12-03T01:41:07Z',
  state: 'открыта',
  closing: 'fix',
}

describe('FindingSchema', () => {
  it('находка аудита с ответом и находка проверки строкой утилиты — по контракту', () => {
    expect(FindingSchema.parse(AUDIT)).toEqual(AUDIT)
    expect(FindingSchema.parse(CHECK)).toEqual(CHECK)
    const { why: _why, ...plain } = AUDIT.decided
    expect(FindingSchema.parse({ ...AUDIT, decided: plain }).decided).toEqual(plain)
  })

  it('род, тяжесть, состояние и закрытие — только словами контракта; ключ не пустой', () => {
    expect(FindingSchema.safeParse({ ...CHECK, kind: 'lint' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, severity: 'warning' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, severity: 'К сведению' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, state: 'решена' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, closing: 'skip' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, code: '' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, ref: '' }).success).toBe(false)
    expect(FindingSchema.safeParse({ ...CHECK, field: '' }).success).toBe(false)
  })
})

describe('MapFindingsResponseSchema', () => {
  const body = {
    open: 1,
    check: { checked_at: '2026-12-03T01:41:07Z', revision: 12 },
    audits: [{ audit: 'xpm-audit', lens: 'point-cut', at: '2026-12-03T01:40:00+03:00' }],
    findings: [CHECK, AUDIT],
  }

  it('находки карты в конверте data: итог проверки — по желанию, null — не запускали', () => {
    expect(MapFindingsResponseSchema.parse({ data: body }).data.findings).toHaveLength(2)
    expect(
      MapFindingsResponseSchema.parse({ data: { ...body, check: null } }).data.check,
    ).toBeNull()
    const { check: _check, ...early } = body
    expect(MapFindingsResponseSchema.parse({ data: early }).data.check).toBeUndefined()
  })

  it('число без ответа и ревизия — не меньше нуля', () => {
    expect(MapFindingsResponseSchema.safeParse({ data: { ...body, open: -1 } }).success).toBe(false)
    expect(
      MapFindingsResponseSchema.safeParse({
        data: { ...body, check: { checked_at: '2026-12-03T01:41:07Z', revision: -1 } },
      }).success,
    ).toBe(false)
  })
})

describe('findingFailureOf', () => {
  it.each([
    ['EXCHANGE_MAP_VIEW_STALE', 'reloaded'],
    ['FINDING_NOT_FOUND', 'gone'],
    ['FINDING_ANSWER_NOT_ALLOWED', 'failed'],
    ['FINDING_WHY_REQUIRED', 'failed'],
    ['EXCHANGE_MAP_READ_ONLY', 'failed'],
    ['EXCHANGE_NO_SIGNATURE', 'failed'],
  ])('%s — %s', (code, failure) => {
    expect(findingFailureOf(new ApiError(409, '/x', { code }))).toBe(failure)
  })

  it('без кода и не ответ сервера — failed', () => {
    expect(findingFailureOf(new ApiError(502, '/x'))).toBe('failed')
    expect(findingFailureOf(new TypeError('Failed to fetch'))).toBe('failed')
  })
})
