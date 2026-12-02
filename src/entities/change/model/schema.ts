import { z } from 'zod'
import { ApiError } from '@/shared/api'

// Правка — одно действие над элементом по адресу: slug действия из словаря действий продукта, адрес элемента,
// у правки одного поля — ещё поле, и новое значение. У нового элемента адрес без id: его выдаёт сервер.
export interface ChangeDraft {
  action: 'add' | 'edit' | 'connect' | 'move'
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
    state: z.string().nullable(),
    items: z.array(ItemSchema),
  }),
})

export type ChangeResult = z.infer<typeof ChangeResultSchema>['data']

// Почему правка не записана. stale — кабинет видел старую версию карты; locked — место держит правка агента без
// ответа; files — файлы карты изменили в обход кабинета; refused — с этой правкой карта была бы неверной или её
// нельзя менять. Их правка с карты уходит. failed — причина неизвестна (нет связи, сбой сервера): правка остаётся на
// карте до повтора или отмены.
export type ChangeFailure = 'stale' | 'locked' | 'files' | 'refused' | 'failed'

const CONFLICTS: Readonly<Record<string, ChangeFailure>> = {
  STALE_VERSION: 'stale',
  ELEMENT_LOCKED: 'locked',
  FILES_CHANGED: 'files',
}

export function failureOf(error: unknown): ChangeFailure {
  if (!(error instanceof ApiError)) return 'failed'
  if (error.status === 409) return CONFLICTS[error.code ?? ''] ?? 'refused'
  return error.status === 422 ? 'refused' : 'failed'
}
