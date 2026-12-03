import { z } from 'zod'
import { ApiError } from '@/shared/api'

// Запись ветки: подпись человека или «агент», время строкой RFC 3339 — как в файле комментариев, и текст.
const PostSchema = z.object({ by: z.string(), at: z.string(), text: z.string() })

const Stamp = z.object({ by: z.string(), at: z.string() })

// Ветка комментариев у элемента — форма файла комментариев карты: номер в карте, адрес элемента, поле первого уровня
// (поля нет — ветка обо всём элементе), открыта или решена — у решённой кто и когда, записи по порядку: первая —
// вопрос, сомнение или поправка, дальше ответы. Число ответов и признак удалённого элемента даёт только API.
const ThreadFields = {
  id: z.number().int().min(1),
  ref: z.string().min(1),
  field: z.string().min(1).optional(),
  posts: z.tuple([PostSchema], PostSchema),
  replies: z.number().int().min(0),
  element_removed: z.boolean(),
}

export const ThreadSchema = z.discriminatedUnion('state', [
  z.object({ ...ThreadFields, state: z.literal('открыт') }),
  z.object({ ...ThreadFields, state: z.literal('решён'), resolved: Stamp }),
])

// Ветки карты (listMapComments): сначала открытые, потом решённые, внутри — по номеру; числа — по всей карте.
export const MapCommentsResponseSchema = z.object({
  data: z.object({
    map: z.string(),
    counts: z.object({ open: z.number().int().min(0), resolved: z.number().int().min(0) }),
    threads: z.array(ThreadSchema),
  }),
})

// Ответ записи — ветка целиком, как в списке.
export const ThreadResponseSchema = z.object({ data: ThreadSchema })

export type Thread = z.infer<typeof ThreadSchema>
export type Post = Thread['posts'][number]
export type MapComments = z.infer<typeof MapCommentsResponseSchema>['data']

// Почему запись не прошла — по коду отказа: reloaded — карту перезагрузили из файлов, вид устарел; gone — ветки нет;
// restore-unavailable — удалённую ветку уже не вернуть: карту перенесли из файлов; same — ветка уже в этом состоянии;
// failed — остальное: нет связи, сбой, карта только для чтения, файлы изменены, нет подписи.
export type CommentFailure = 'reloaded' | 'gone' | 'restore-unavailable' | 'same' | 'failed'

const CODES: Readonly<Record<string, CommentFailure>> = {
  EXCHANGE_MAP_VIEW_STALE: 'reloaded',
  COMMENT_NOT_FOUND: 'gone',
  COMMENT_RESTORE_UNAVAILABLE: 'restore-unavailable',
  COMMENT_ALREADY_RESOLVED: 'same',
  COMMENT_NOT_RESOLVED: 'same',
}

export function commentFailureOf(error: unknown): CommentFailure {
  if (!(error instanceof ApiError)) return 'failed'
  return CODES[error.code ?? ''] ?? 'failed'
}
