import { z } from 'zod'
import { ApiError } from '@/shared/api'

// Находка карты: смысловой аудит (audit) или проверка карты утилитой слоя (check). Ключ — правило, адрес элемента и
// поле; тяжесть и состояние — словами канона. У аудита — чем грозит, как исправить и на чём основана; у проверки —
// строка утилиты целиком в title. closing — чем закрывается: ответом, исправлением (ошибка проверки) или действием.
export const FindingSchema = z.object({
  kind: z.enum(['audit', 'check']),
  code: z.string().min(1),
  ref: z.string().min(1),
  field: z.string().min(1).optional(),
  audit: z.string(),
  lens: z.string(),
  severity: z.enum(['ошибка', 'предупреждение', 'подсказка']),
  title: z.string(),
  risk: z.string().optional(),
  suggestion: z.string().optional(),
  evidence: z.string().optional(),
  at: z.string(),
  state: z.enum(['открыта', 'править', 'принята', 'ложная']),
  decided: z.object({ by: z.string(), at: z.string(), why: z.string().optional() }).optional(),
  closing: z.enum(['answer', 'fix', 'act']),
})

// Находки карты (listMapFindings): сколько ждут ответа, итог проверки карты (null — её ещё не запускали), прогоны
// смыслового аудита по лучам (пусто — аудит ещё не запускали) и находки в порядке сервиса.
export const MapFindingsResponseSchema = z.object({
  data: z.object({
    open: z.number().int().min(0),
    check: z.object({ checked_at: z.string(), revision: z.number().int().min(0) }).nullish(),
    audits: z.array(z.object({ audit: z.string(), lens: z.string(), at: z.string() })),
    findings: z.array(FindingSchema),
  }),
})

export const FindingResponseSchema = z.object({ data: FindingSchema })

export type Finding = z.infer<typeof FindingSchema>
export type MapFindings = z.infer<typeof MapFindingsResponseSchema>['data']
export type FindingState = Finding['state']

// Почему ответ не записан: reloaded — карту перезагрузили из файлов, вид устарел; gone — находки уже нет; failed —
// остальное: нет связи, сбой, карта только для чтения, ответ не по форме.
export type FindingFailure = 'reloaded' | 'gone' | 'failed'

const CODES: Readonly<Record<string, FindingFailure>> = {
  EXCHANGE_MAP_VIEW_STALE: 'reloaded',
  FINDING_NOT_FOUND: 'gone',
}

export function findingFailureOf(error: unknown): FindingFailure {
  if (!(error instanceof ApiError)) return 'failed'
  return CODES[error.code ?? ''] ?? 'failed'
}
