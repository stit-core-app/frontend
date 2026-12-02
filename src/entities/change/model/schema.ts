import { z } from 'zod'
import { ApiError } from '@/shared/api'

// Правка — одно действие над элементом по адресу: slug действия из словаря действий продукта, адрес элемента,
// у правки одного поля — ещё поле, и новое значение. У нового элемента адрес без id: его выдаёт сервер. Отмена —
// действие над документом целиком, значение — номер своей последней правки.
export interface ChangeDraft {
  action: 'add' | 'edit' | 'connect' | 'move' | 'undo'
  target: { ref: string; field?: string }
  value: unknown
}

const ItemSchema = z.object({
  ref: z.string(),
  field: z.string().optional(),
  op: z.enum(['добавление', 'изменение', 'удаление', 'перестановка']),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
})

// Ответ на правку: номер в журнале, новая версия карты, статус (у правки человека его нет) и что изменилось.
export const ChangeResultSchema = z.object({
  data: z.object({
    n: z.number().int().min(1),
    version: z.number().int().min(0),
    state: z.string().nullish(),
    // Пустой список сервер отдаёт как null.
    items: z
      .array(ItemSchema)
      .nullable()
      .transform((items) => items ?? []),
  }),
})

export type ChangeResult = z.infer<typeof ChangeResultSchema>['data']

// Почему правку не записали — по коду отказа бэкенда:
// stale — карту изменили после того, как её открыли; reloaded — её перезагрузили из файлов; locked — место держит
// правка агента без ответа; files — файлы карты изменили мимо кабинета; stable — карта устойчивая; read-only —
// встроенная карта; signature — правку нечем подписать; id-taken — такой id в карте был; reference — правка рвёт
// ссылку внутри карты; missing — элемента или поля правки нет; map-missing — нет карты; rejected — правка не по виду
// действия или карта после неё не по схеме; check-failed — проверка карты после правки нашла ошибку; files-invalid —
// файлы карты не по схемам слоя; changed — отменяемое изменили после правки; undo-unavailable — отменить можно только
// свою последнюю правку; link-exists — такая линия уже есть; nothing — правка ничего не меняет; forbidden — правку не
// принимают; failed — нет ответа, сбой сервера или отказ без известного кода.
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
  | 'failed'

const CODES: Readonly<Record<string, ChangeFailure>> = {
  EXCHANGE_STALE_VERSION: 'stale',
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
}

export function failureOf(error: unknown): ChangeFailure {
  if (!(error instanceof ApiError)) return 'failed'
  const known = CODES[error.code ?? '']
  if (known) return known
  return error.status === 403 ? 'forbidden' : 'failed'
}
