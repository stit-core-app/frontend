// Окно «Добавить карту»: черновик полей, их ошибки и тело новой карты.

export type Modality = 'как есть' | 'как будет' | 'гибрид'
export const MODALITIES: readonly Modality[] = ['как есть', 'как будет', 'гибрид']

// Ключ модальности в строках реестра: подпись карты в списке и подсказка варианта.
export const modalityKey = (modality: string) =>
  modality === 'как будет' ? 'tobe' : modality === 'гибрид' ? 'hybrid' : 'other'

// Пределы атрибутов карты — по описи объектов продукта.
export const LIMITS = { name: 80, purpose: 300, boundary: 160, context: 300 } as const

export interface Draft {
  name: string
  modality: Modality | undefined
  purpose: string
  start: string
  end: string
  context: string
  // Пара или точка: pair:<карта> или point:<карта>/<id точки>.
  relation: string | undefined
}

export const EMPTY: Draft = {
  name: '',
  modality: undefined,
  purpose: '',
  start: '',
  end: '',
  context: '',
  relation: undefined,
}

export type FieldName = 'name' | 'modality' | 'purpose' | 'start' | 'end' | 'context' | 'relation'

// Необязательное — в свёрнутом разделе: ошибка в нём раскрывает раздел.
export const OPTIONAL: readonly FieldName[] = ['purpose', 'start', 'end', 'context', 'relation']

// Ошибки полей в порядке окна. Длину видно сразу при вводе; пустое обязательное и пару той же модальности — после
// «Добавить».
export function problemsOf(
  draft: Draft,
  pairModality: string | undefined,
  submitted: boolean,
): FieldName[] {
  const out: FieldName[] = []
  if (submitted && draft.name.trim() === '') out.push('name')
  if (submitted && draft.modality === undefined) out.push('modality')
  if (draft.purpose.length > LIMITS.purpose) out.push('purpose')
  if (draft.start.length > LIMITS.boundary) out.push('start')
  if (draft.end.length > LIMITS.boundary) out.push('end')
  if (draft.context.length > LIMITS.context) out.push('context')
  if (submitted && pairModality !== undefined && pairModality === draft.modality) {
    out.push('relation')
  }
  return out
}

export type Relation = { kind: 'pair'; map: string } | { kind: 'point'; map: string; id: string }

export function relationOf(value: string | undefined): Relation | undefined {
  const pair = /^pair:(.+)$/.exec(value ?? '')
  if (pair?.[1] !== undefined) return { kind: 'pair', map: pair[1] }
  const point = /^point:([^/]+)\/(.+)$/.exec(value ?? '')
  if (point?.[1] !== undefined && point[2] !== undefined) {
    return { kind: 'point', map: point[1], id: point[2] }
  }
  return undefined
}

export interface NewMap {
  name: string
  modality: Modality
  purpose?: string
  boundary?: { start?: string; end?: string }
  context?: string
  pair?: string
}

// Тело новой карты: пустые необязательные поля не уходят, пара — адрес карты, точку связывает вторая запись.
export function newMapOf(draft: Draft, modality: Modality, relation: Relation | undefined): NewMap {
  const purpose = draft.purpose.trim()
  const start = draft.start.trim()
  const end = draft.end.trim()
  const context = draft.context.trim()
  return {
    name: draft.name.trim(),
    modality,
    ...(purpose === '' ? {} : { purpose }),
    ...(start === '' && end === ''
      ? {}
      : { boundary: { ...(start === '' ? {} : { start }), ...(end === '' ? {} : { end }) } }),
    ...(context === '' ? {} : { context }),
    ...(relation?.kind === 'pair' ? { pair: relation.map } : {}),
  }
}
