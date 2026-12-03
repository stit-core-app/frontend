import type { ChangeDraft } from '@/entities/change'
import {
  type ElementKind,
  EVENT_ROLES,
  elementRef,
  nodeTitle,
  type PropertyKey,
  type XpmLink,
  type XpmMap,
  type XpmNode,
  type XpmZone,
} from '@/entities/xpm-map'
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

// Свойства узла, которые правят текстом: свойство панели — поле карты.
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

// Признаки узла: включённый пишет в поле это значение, выключенный поле снимает.
export const SWITCH_VALUE = {
  optional: true,
  control: 'вне контроля',
  wip: true,
} as const satisfies Partial<Record<PropertyKey, string | true>>

export type SwitchProperty = keyof typeof SWITCH_VALUE

export const isSwitchProperty = (key: PropertyKey): key is SwitchProperty =>
  Object.hasOwn(SWITCH_VALUE, key)

// Значения выбора по нотации. Дорожку выбирают из дорожек карты, точку вехи — из её точек.
export const CHOICES = {
  basis: ['решение', 'изменение', 'контакт'],
  edge: ['начало', 'продолжение'],
  role: EVENT_ROLES,
} as const

export type ChoiceProperty = keyof typeof CHOICES | 'lane' | 'attach'

export type EditableProperty = TextProperty | SwitchProperty | ChoiceProperty

// Поля узла, которые правят в панели, по порядку панели. Зависимое — только когда записано, от чего оно зависит:
// «Когда бывает» — у опциональной точки, «Почему вне контроля» — у точки вне контроля, точка вехи — у вехи, источник и
// код — у внешнего сигнала. Ряд и участников совместной точки правит агент.
export function fieldsOf(node: XpmNode): EditableProperty[] {
  if (node.type === 'point') {
    return [
      'lane',
      'basis',
      'edge',
      'optional',
      ...(node.optional ? (['condition'] as const) : []),
      'control',
      ...(node.control === 'вне контроля' ? (['control-reason'] as const) : []),
      'wip',
      'note',
    ]
  }
  if (node.type === 'event') {
    return [
      'role',
      'lane',
      ...(node.role === 'веха' ? (['attach'] as const) : []),
      ...(node.role === 'внешний сигнал' ? (['source', 'code'] as const) : []),
      'note',
    ]
  }
  return ['lane', 'note']
}

export interface ChoiceOption {
  value: string
  label: string
}

// Пункты выбора по порядку: «Не указано» — пустое значение, оно снимает поле; у дорожки его нет — узел всегда на
// дорожке. Значение нотации — с прописной, точка — именем и номером, как в свойствах.
export function choiceOptions(
  key: ChoiceProperty,
  map: XpmMap,
  order: readonly string[],
  none: string,
): ChoiceOption[] {
  if (key === 'lane') return map.lanes.map((lane) => ({ value: lane.id, label: lane.name }))
  const values =
    key === 'attach'
      ? order
          .filter((id) => map.nodes.some((node) => node.id === id && node.type === 'point'))
          .map((id) => ({ value: id, label: nodeTitle(map, id) }))
      : CHOICES[key].map((value) => ({ value, label: capital(value) }))
  return [{ value: '', label: none }, ...values]
}

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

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

// Снять линию — правка поля links карты: весь список без неё, остальные линии — в прежнем порядке; без последней линии
// поля нет.
export const cutDraft = (map: string, links: readonly XpmLink[], link: XpmLink): ChangeDraft => {
  const rest = links.filter((item) => item !== link)
  return {
    action: 'edit',
    target: { ref: elementRef(map, 'map'), field: 'links' },
    value: rest.length > 0 ? rest : null,
  }
}

// Новая линия — линия тока от первого узла ко второму.
export const connectDraft = (map: string, from: string, to: string): ChangeDraft => ({
  action: 'connect',
  target: { ref: elementRef(map, 'map') },
  value: { from, to, type: 'ток' },
})

// Перенос узла — дорожка и поле `at`, а без него — только дорожка: столбец узла держат его линии. Ряд на другой дорожке
// сервер снимает сам.
export const moveDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  place: { lane: string; at?: number },
): ChangeDraft => ({
  action: 'move',
  target: { ref: elementRef(map, kind, id) },
  value: place,
})

const SPAN_FIELDS = ['from', 'to', 'lanes'] as const

// Участок серой зоны — правками её полей: сервер правит поле за правкой, поле с тем же значением не трогают.
export function spanDrafts(
  map: string,
  zone: XpmZone,
  span: { from: string; to: string; lanes: readonly string[] },
): ChangeDraft[] {
  const ref = elementRef(map, 'zone', zone.id)
  const now = { from: zone.from, to: zone.to, lanes: zone.lanes ?? [] }
  return SPAN_FIELDS.filter(
    (field) => JSON.stringify(now[field]) !== JSON.stringify(span[field]),
  ).map((field) => ({
    action: 'edit',
    target: { ref, field },
    value: field === 'lanes' ? [...span.lanes] : span[field],
  }))
}

// Признак: включённый — значение признака, выключенный — поле снимается.
export const switchDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  key: SwitchProperty,
  on: boolean,
): ChangeDraft => ({
  action: 'edit',
  target: { ref: elementRef(map, kind, id), field: key },
  value: on ? SWITCH_VALUE[key] : null,
})

// Выбор: дорожка — перенос на неё, остальное — правка поля; «Не указано» снимает поле.
export const choiceDraft = (
  map: string,
  kind: ElementKind,
  id: string,
  key: ChoiceProperty,
  value: string,
): ChangeDraft =>
  key === 'lane' ? moveDraft(map, kind, id, { lane: value }) : editDraft(map, kind, id, key, value)
