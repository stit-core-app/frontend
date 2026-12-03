import { z } from 'zod/mini'
import { ApiError } from '@/shared/api'

// Правка — одно действие над элементом по адресу: slug действия из словаря действий продукта, адрес элемента,
// у правки одного поля — ещё поле, и новое значение. У нового элемента адрес без id: его выдаёт сервер. Удаление —
// элемента или его поля, значения у него нет. Отмена — действие над документом целиком, значение — номер своей
// последней правки.
export interface ChangeDraft {
  action: 'add' | 'edit' | 'connect' | 'move' | 'remove' | 'undo'
  target: { ref: string; field?: string }
  value: unknown
}

// Действующая правка места: последняя, что меняла его после вида автора; у переноса — его автор и время.
const StampSchema = z.object({ n: z.int().check(z.minimum(1)), by: z.string(), at: z.string() })

// Элемент правки: адрес, поле, вид, значения до и после. У столкновения before — что видел автор, after — что он хотел,
// current — что на месте сейчас (места на карте нет — значения нет), change — действующая правка места.
export const ChangeItemSchema = z.object({
  ref: z.string(),
  field: z.optional(z.string()),
  op: z.enum(['добавление', 'изменение', 'удаление', 'перестановка']),
  before: z.optional(z.unknown()),
  after: z.optional(z.unknown()),
  current: z.optional(z.unknown()),
  change: z.nullish(StampSchema),
})

export type ChangeItem = z.infer<typeof ChangeItemSchema>

// Статус правки, которая легла столкновением: её место изменили после вида автора, на карту она не встала и ждёт
// выбора.
export const COLLISION = 'столкновение'

// Ответ на правку: номер в журнале, новая версия карты, статус (у правки человека его нет, столкновение — COLLISION) и
// что изменилось.
export const ChangeResultSchema = z.object({
  data: z.object({
    n: z.int().check(z.minimum(1)),
    version: z.int().check(z.minimum(0)),
    state: z.nullish(z.string()),
    // Пустой список сервер отдаёт как null.
    items: z.pipe(
      z.nullable(z.array(ChangeItemSchema)),
      z.transform((items) => items ?? []),
    ),
  }),
})

export type ChangeResult = z.infer<typeof ChangeResultSchema>['data']

// Разбор столкновения: confirm — взять пришедшее, reject — оставить действующее.
export type Decision = 'confirm' | 'reject'

// Ответ на разбор столкновения: правка разбора (у confirm — пришедшее на месте действующего, у reject — след
// отклонённого) и разобранное столкновение — номер и статус после разбора.
export const DecisionResultSchema = z.object({
  data: z.extend(ChangeResultSchema.shape.data, {
    decided: z.object({
      n: z.int().check(z.minimum(1)),
      state: z.enum(['подтверждено', 'отклонено']),
    }),
  }),
})

export type DecisionResult = z.infer<typeof DecisionResultSchema>['data']

// Статус правки в журнале: допущение агента и столкновение ждут ответа, разобранная — подтверждена или отклонена; у
// правки человека статуса нет.
export const CHANGE_STATES = ['допущение', 'столкновение', 'подтверждено', 'отклонено'] as const
export type ChangeState = (typeof CHANGE_STATES)[number]

// Отбор листа «Правки»: все неразобранные, только допущения или только столкновения.
export type PendingFilter = 'all' | 'assumed' | 'collisions'
export const PENDING_STATES: Readonly<Record<PendingFilter, readonly ChangeState[]>> = {
  all: ['допущение', 'столкновение'],
  assumed: ['допущение'],
  collisions: ['столкновение'],
}

// Правка журнала карты — как в файле правок: кто, когда, действие, статус и элементы; у разобранной — правка разбора,
// кто, когда и какой правка была до разбора; у правки разбора — номера разобранных ею.
export const JournalChangeSchema = z.object({
  n: z.int().check(z.minimum(1)),
  at: z.string(),
  by: z.string(),
  action: z.string(),
  state: z.nullable(z.enum(CHANGE_STATES)),
  decided: z.nullish(
    z.object({
      n: z.int().check(z.minimum(1)),
      by: z.string(),
      at: z.string(),
      from: z.optional(z.enum(['допущение', 'столкновение'])),
    }),
  ),
  // Пустые списки сервер отдаёт как null.
  items: ChangeResultSchema.shape.data.shape.items,
  decides: z.pipe(
    z.nullable(z.array(z.int().check(z.minimum(1)))),
    z.transform((decides) => decides ?? []),
  ),
})

export type JournalChange = z.infer<typeof JournalChangeSchema>

// Лист правок карты: версия журнала — по ней виден устаревший список; счётчики — по всему журналу, кроме matched:
// столько правок под отбором без учёта страницы.
export const MapChangesSchema = z.object({
  data: z.object({
    map: z.string(),
    version: z.int().check(z.minimum(0)),
    counts: z.object({
      pending: z.int().check(z.minimum(0)),
      assumed: z.int().check(z.minimum(0)),
      collisions: z.int().check(z.minimum(0)),
      confirmed: z.int().check(z.minimum(0)),
      rejected: z.int().check(z.minimum(0)),
      matched: z.int().check(z.minimum(0)),
    }),
    changes: z.pipe(
      z.nullable(z.array(JournalChangeSchema)),
      z.transform((changes) => changes ?? []),
    ),
  }),
})

export type MapChanges = z.infer<typeof MapChangesSchema>['data']

// Почему правку не записали — по коду отказа бэкенда:
// stale — у сервера другая версия карты, чем видел кабинет: её изменили после того, как открыли, или такой версии не
// было; reloaded — её перезагрузили из файлов; locked — место держит
// правка агента без ответа; files — файлы карты изменили мимо кабинета; stable — карта устойчивая; read-only —
// встроенная карта; signature — правку нечем подписать; id-taken — такой id в карте был; reference — правка рвёт
// ссылку внутри карты; missing — элемента или поля правки нет; map-missing — нет карты; rejected — правка не по виду
// действия или карта после неё не по схеме; check-failed — проверка карты после правки нашла ошибку; files-invalid —
// файлы карты не по схемам слоя; changed — отменяемое изменили после правки; undo-unavailable — отменить можно только
// свою последнюю правку; link-exists — такая линия уже есть; nothing — правка ничего не меняет; forbidden — правку не
// принимают; change-missing — правки с этим номером в журнале нет; decided — столкновение уже разобрали;
// not-collision — правка с этим номером — не столкновение; failed — нет ответа, сбой сервера или отказ без известного
// кода.
export type ChangeFailure =
  | 'stale'
  | 'reloaded'
  | 'locked'
  | 'files'
  | 'stable'
  | 'read-only'
  | 'signature'
  | 'id-taken'
  | 'reference'
  | 'missing'
  | 'map-missing'
  | 'rejected'
  | 'check-failed'
  | 'files-invalid'
  | 'changed'
  | 'undo-unavailable'
  | 'link-exists'
  | 'nothing'
  | 'forbidden'
  | 'change-missing'
  | 'decided'
  | 'not-collision'
  | 'failed'

const CODES: Readonly<Record<string, ChangeFailure>> = {
  EXCHANGE_STALE_VERSION: 'stale',
  EXCHANGE_VERSION_AHEAD: 'stale',
  EXCHANGE_MAP_VIEW_STALE: 'reloaded',
  EXCHANGE_ELEMENT_LOCKED: 'locked',
  EXCHANGE_MAP_FILES_CHANGED: 'files',
  EXCHANGE_MAP_STABLE: 'stable',
  EXCHANGE_MAP_READ_ONLY: 'read-only',
  EXCHANGE_NO_SIGNATURE: 'signature',
  EXCHANGE_ID_TAKEN: 'id-taken',
  EXCHANGE_REFERENCE_BROKEN: 'reference',
  EXCHANGE_ELEMENT_NOT_FOUND: 'missing',
  EXCHANGE_MAP_NOT_FOUND: 'map-missing',
  EXCHANGE_CHANGE_INVALID: 'rejected',
  EXCHANGE_INVALID_RESULT: 'rejected',
  EXCHANGE_EDIT_CHECK_FAILED: 'check-failed',
  EXCHANGE_INVALID_MAP_FILES: 'files-invalid',
  EXCHANGE_ELEMENT_CHANGED: 'changed',
  EXCHANGE_UNDO_UNAVAILABLE: 'undo-unavailable',
  EXCHANGE_LINK_EXISTS: 'link-exists',
  EXCHANGE_NOTHING_CHANGED: 'nothing',
  EXCHANGE_AGENT_EDITS_DISABLED: 'forbidden',
  EXCHANGE_CHANGE_NOT_FOUND: 'change-missing',
  EXCHANGE_CHANGE_DECIDED: 'decided',
  EXCHANGE_CHANGE_NOT_PENDING: 'not-collision',
  EXCHANGE_CHANGE_NOT_COLLISION: 'not-collision',
  EXCHANGE_AGENT_CANNOT_DECIDE: 'forbidden',
}

export function failureOf(error: unknown): ChangeFailure {
  if (!(error instanceof ApiError)) return 'failed'
  const known = CODES[error.code ?? '']
  if (known) return known
  return error.status === 403 ? 'forbidden' : 'failed'
}
