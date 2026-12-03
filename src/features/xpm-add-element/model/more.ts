import type { ChangeDraft } from '@/entities/change'
import { elementRef, type XpmNode } from '@/entities/xpm-map'
import type { NewKind } from './new-node'

// Что добавляют на карту: узлы, а ещё барьер к выбранной точке, этап с выбранного узла, серую зону на участок между
// двумя точками и коридор с выбранного события.
export type AddKind = NewKind | 'barrier' | 'stage' | 'zone' | 'corridor'

// Участок серой зоны: первая и последняя точка и дорожки между ними.
export interface ZoneSpan {
  from: string
  to: string
  lanes: readonly string[]
}

// Барьер — строка в поле barriers точки: правка поля целиком, прежние барьеры на месте.
export const barrierDraft = (map: string, point: XpmNode, text: string): ChangeDraft => ({
  action: 'edit',
  target: { ref: elementRef(map, point.type, point.id), field: 'barriers' },
  value: [...(point.barriers ?? []), { text }],
})

// Новый этап, серая зона и коридор — без id: его выдаёт сервер.
export const stageDraft = (map: string, from: string, name: string): ChangeDraft => ({
  action: 'add',
  target: { ref: elementRef(map, 'stage') },
  value: { name, from },
})

export const zoneDraft = (map: string, { from, to, lanes }: ZoneSpan): ChangeDraft => ({
  action: 'add',
  target: { ref: elementRef(map, 'zone') },
  value: { kind: 'серая зона', from, to, lanes: [...lanes] },
})

export const corridorDraft = (map: string, from: string, event: string): ChangeDraft => ({
  action: 'add',
  target: { ref: elementRef(map, 'corridor') },
  value: { from, event },
})
