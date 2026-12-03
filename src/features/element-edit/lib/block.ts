import type { ChangeDraft } from '@/entities/change'
import { type ElementKind, elementRef, type XpmMap, type XpmNode } from '@/entities/xpm-map'
import type { TextKey } from '@/shared/i18n'

// Подразделы блока под точкой, которые правят в панели, по порядку нотации; таблицу решений, мысли, чувства, инсайты
// и идеи правит агент.
export const BLOCK_FIELDS = ['channels', 'in', 'actions', 'barriers', 'means', 'out'] as const
export type BlockField = (typeof BLOCK_FIELDS)[number]

export const BLOCK_WORDS = {
  channels: {
    label: 'karta.blok-pod-tochkoj.channels.label',
    add: 'karta.blok-pod-tochkoj.channels-add.action',
  },
  in: { label: 'karta.blok-pod-tochkoj.in.label', add: 'karta.blok-pod-tochkoj.in-add.action' },
  actions: {
    label: 'karta.blok-pod-tochkoj.actions.label',
    add: 'karta.blok-pod-tochkoj.actions-add.action',
  },
  barriers: {
    label: 'karta.blok-pod-tochkoj.barriers.label',
    add: 'karta.blok-pod-tochkoj.barrier-add.action',
  },
  means: {
    label: 'karta.blok-pod-tochkoj.means.label',
    add: 'karta.blok-pod-tochkoj.means-add.action',
  },
  out: { label: 'karta.blok-pod-tochkoj.out.label', add: 'karta.blok-pod-tochkoj.out-add.action' },
} as const satisfies Record<BlockField, { label: TextKey; add: TextKey }>

// Предел пункта в знаках: вход, действия и выход — короткие строки, барьер и средства — подлиннее.
export const ITEM_LIMIT = {
  in: 120,
  actions: 120,
  barriers: 160,
  means: 160,
  out: 120,
  remedies: 160,
} as const satisfies Record<Exclude<BlockField, 'channels'> | 'remedies', number>

export const MARKS = ['есть', 'строим', 'кандидат'] as const
export type Mark = (typeof MARKS)[number]

export const MARK_WORDS = {
  есть: 'karta.blok-pod-tochkoj.mark-exists.label',
  строим: 'karta.blok-pod-tochkoj.mark-building.label',
  кандидат: 'karta.blok-pod-tochkoj.mark-candidate.label',
} as const satisfies Record<Mark, TextKey>

export const BASES = ['исследование', 'гипотеза', 'допущение'] as const

export const BASIS_WORDS = {
  исследование: 'karta.blok-pod-tochkoj.basis-research.label',
  гипотеза: 'karta.blok-pod-tochkoj.basis-hypothesis.label',
  допущение: 'karta.blok-pod-tochkoj.basis-assumption.label',
} as const satisfies Record<(typeof BASES)[number], TextKey>

// Пункт подраздела, как его пишет карта: строка или запись с текстом и, смотря по подразделу, каналом, пометкой и
// природой.
export type Entry =
  | string
  | {
      text: string
      channel?: string | undefined
      status?: Mark | undefined
      nature?: string | undefined
    }
export type Barrier = NonNullable<XpmNode['barriers']>[number]

export const textOf = (entry: Entry): string => (typeof entry === 'string' ? entry : entry.text)

// Канал пункта; нет — пустая строка.
export const channelOf = (entry: Entry): string =>
  typeof entry === 'string' ? '' : (entry.channel ?? '')

// Пометка средства или средства снятия: средство снятия без пометки — кандидат.
export const markOf = (entry: Entry): Mark =>
  typeof entry === 'string' ? 'кандидат' : (entry.status ?? 'кандидат')

export const isThing = (entry: Entry): boolean =>
  typeof entry !== 'string' && entry.nature === 'вещь'

// Новый пункт подраздела: у средства пометка обязательна — новое пока кандидат; барьер — всегда запись с текстом.
export function freshEntry(field: BlockField, text: string): unknown {
  if (field === 'means') return { text, status: 'кандидат' }
  if (field === 'barriers') return { text }
  return text
}

// Пункт с новым текстом: строка остаётся строкой, у записи меняется только текст.
export const withText = (entry: Entry, text: string): unknown =>
  typeof entry === 'string' ? text : { ...entry, text }

// Пункт с каналом; пустой канал снимает его. Пункт, у которого, кроме текста, ничего не осталось, — строкой, как его
// пишет агент.
export function withChannel(entry: Entry, channel: string): unknown {
  const fields: Record<string, unknown> = typeof entry === 'string' ? { text: entry } : { ...entry }
  if (channel === '') delete fields.channel
  else fields.channel = channel
  return Object.keys(fields).length === 1 ? fields.text : fields
}

export const withMark = (entry: Entry, mark: Mark): unknown => ({
  ...(typeof entry === 'string' ? { text: entry } : entry),
  status: mark,
})

// Барьер с основой; пустая снимает её.
export function withBasis(barrier: Barrier, basis: string): unknown {
  const fields: Record<string, unknown> = { ...barrier }
  if (basis === '') delete fields.basis
  else fields.basis = basis
  return fields
}

// Барьер со средствами снятия; без них поля нет.
export function withRemedies(barrier: Barrier, remedies: readonly unknown[]): unknown {
  const fields: Record<string, unknown> = { ...barrier }
  if (remedies.length === 0) delete fields.remedies
  else fields.remedies = remedies
  return fields
}

// Список, в котором пункт номер index заменён; null — пункт убран.
export const replaced = (list: readonly unknown[], index: number, entry: unknown): unknown[] =>
  list.flatMap((item, at) => (at !== index ? [item] : entry === null ? [] : [entry]))

// Точка своей дорожки, из которой в эту ведёт линия тока: её выход — вход, пока вход не записан.
export function feederOf(node: XpmNode, map: XpmMap): XpmNode | undefined {
  return (map.links ?? [])
    .filter((link) => link.to === node.id && link.type === 'ток')
    .map((link) => map.nodes.find((item) => item.id === link.from))
    .find((item) => item?.type === 'point' && item.lane === node.lane)
}

// Подраздел целиком — правка поля узла; пустой список снимает поле.
export const listDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  field: BlockField,
  items: readonly unknown[],
): ChangeDraft => ({
  action: 'edit',
  target: { ref: elementRef(map, kind, id), field },
  value: items.length > 0 ? items : null,
})

// Новый канал карты: id ему даёт сервер — латиницей из имени.
export const channelDraft = (map: string, name: string): ChangeDraft => ({
  action: 'add',
  target: { ref: elementRef(map, 'channel') },
  value: { name },
})

// id элемента этого вида, который правка добавила; правка его не добавила — undefined.
export function addedId(
  items: readonly { ref: string; op: string }[],
  kind: string,
): string | undefined {
  const own = new RegExp(`^xpm:${kind}:[^/]+/(.+)$`)
  return items
    .filter((item) => item.op === 'добавление')
    .map((item) => own.exec(item.ref)?.[1])
    .find((id) => id !== undefined)
}
