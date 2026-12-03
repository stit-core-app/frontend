import type { AddKind, ZoneSpan } from '@/features/xpm-add-element'
import type { TextKey } from '@/shared/i18n'
import type { MapSelection } from '../model/selection'
import { need } from './access'
import type { MapLayout } from './layout'
import type { Model } from './model'

// Столбец — знаки, чьи середины ближе этого: так же столбец этапа видит его граница (model/stages).
const COLUMN = 0.6

type Place = MapLayout['nodes'][number]

const placeOf = (layout: MapLayout, id: string) =>
  layout.nodes.find((place) => place.node.id === id)

// Почему пункт «Добавить» недоступен: барьеру нужна выбранная точка, этапу — выбранный узел в столбце, с которого
// этап ещё не начинается, серой зоне — точки на карте, коридору — выбранное событие.
export function addReasons(
  model: Model,
  layout: MapLayout,
  selected: MapSelection | null,
): Partial<Record<AddKind, TextKey>> {
  const node = selected?.kind === 'node' ? model.nodes.get(selected.id) : undefined
  const reasons: Partial<Record<AddKind, TextKey>> = {}
  if (node?.type !== 'point') reasons.barrier = 'karta.pravka-karty.need-point.tooltip'
  if (!node) reasons.stage = 'karta.pravka-karty.need-node.tooltip'
  else if (stageAt(model, layout, node.id))
    reasons.stage = 'karta.pravka-karty.stage-exists.tooltip'
  if (pointsOf(layout).length === 0) reasons.zone = 'karta.pravka-karty.need-points.tooltip'
  if (node?.type !== 'event') reasons.corridor = 'karta.pravka-karty.need-event.tooltip'
  return reasons
}

// Модель и раскладка — одной раскладки: узел модели в ней есть всегда.
function stageAt(model: Model, layout: MapLayout, id: string) {
  const own = need(placeOf(layout, id)).x
  return model.stages.some((stage) => Math.abs(need(placeOf(layout, stage.from)).x - own) < COLUMN)
}

export const pointsOf = (layout: MapLayout): Place[] =>
  layout.nodes.filter(({ node }) => node.type === 'point')

// Участок серой зоны по двум точкам: первая — левая, последнюю левее первой кабинет ставит местами сам; дорожки — от
// дорожки одной точки до дорожки другой в порядке карты.
export function zoneSpan(model: Model, layout: MapLayout, a: string, b: string): ZoneSpan {
  const swap = need(placeOf(layout, b)).x < need(placeOf(layout, a)).x
  const lanes = model.lanes.map(({ id }) => id)
  const ends = [a, b].map((id) => lanes.indexOf(need(model.nodes.get(id)).lane))
  return {
    from: swap ? b : a,
    to: swap ? a : b,
    lanes: lanes.slice(Math.min(...ends), Math.max(...ends) + 1),
  }
}
