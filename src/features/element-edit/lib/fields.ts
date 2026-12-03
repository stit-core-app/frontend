import type { ChangeDraft } from '@/entities/change'
import { type ElementKind, elementRef, type PropertyKey, type XpmNode } from '@/entities/xpm-map'
import type { TextKey } from '@/shared/i18n'

type Named = Exclude<ElementKind, 'link'>

// Имя элемента — полем в шапке панели: подпись поля и что сделать, если его оставили пустым.
export const NAME_FIELD = {
  point: {
    label: 'karta.pravka-karty.point-name.label',
    error: 'karta.pravka-karty.point-name.error',
  },
  trigger: {
    label: 'karta.pravka-karty.trigger-question.label',
    error: 'karta.pravka-karty.trigger-question.error',
  },
  event: {
    label: 'karta.pravka-karty.event-name.label',
    error: 'karta.pravka-karty.event-name.error',
  },
  lane: {
    label: 'karta.pravka-karty.lane-name.label',
    error: 'karta.pravka-karty.lane-name.error',
  },
} as const satisfies Record<Named, { label: TextKey; error: TextKey }>

// Свойства узла, которые правят текстом: свойство панели — поле карты. Остальные — выбор и признаки.
export const TEXT_FIELD = {
  source: 'source',
  code: 'code',
  condition: 'condition',
  'control-reason': 'control_reason',
  note: 'note',
} as const satisfies Partial<Record<PropertyKey, string>>

export type TextProperty = keyof typeof TEXT_FIELD

export const isTextProperty = (key: PropertyKey): key is TextProperty =>
  Object.hasOwn(TEXT_FIELD, key)

// Текстовые поля узла по порядку панели. Зависимое — только когда записано, от чего оно зависит: «Когда бывает» — у
// опциональной точки, «Почему вне контроля» — у точки вне контроля, источник и код — у внешнего сигнала.
export function textFieldsOf(node: XpmNode): TextProperty[] {
  if (node.type === 'point') {
    return [
      ...(node.optional ? (['condition'] as const) : []),
      ...(node.control === 'вне контроля' ? (['control-reason'] as const) : []),
      'note',
    ]
  }
  if (node.type === 'event' && node.role === 'внешний сигнал') return ['source', 'code', 'note']
  return ['note']
}

// Новое значение поля; пустое — поле снимается, как у сервера.
export const editDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  field: string,
  value: string,
): ChangeDraft => ({
  action: 'edit',
  target: { ref: elementRef(map, kind, id), field },
  value: value === '' ? null : value,
})

// Узел уходит с карты вместе со своими линиями.
export const removeDraft = (map: string, kind: ElementKind, id: string): ChangeDraft => ({
  action: 'remove',
  target: { ref: elementRef(map, kind, id) },
  value: null,
})

// Новая линия — линия тока от первого узла ко второму.
export const connectDraft = (map: string, from: string, to: string): ChangeDraft => ({
  action: 'connect',
  target: { ref: elementRef(map, 'map') },
  value: { from, to, type: 'ток' },
})

// Перенос узла — дорожка и поле `at`; ряд на другой дорожке сервер снимает сам.
export const moveDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  place: { lane: string; at: number },
): ChangeDraft => ({
  action: 'move',
  target: { ref: elementRef(map, kind, id) },
  value: place,
})
