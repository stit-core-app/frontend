import { type RefObject, useLayoutEffect, useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import type { ZoneSpan } from '@/features/xpm-add-element'
import { t } from '@/shared/i18n'
import { zoneSpan } from '../lib/add-rules'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { type Cell, freeCells, movedTo } from '../lib/place'
import type { Select } from '../model/selection'
import { ZonePick } from './map-adding-more'
import type { IslandMode } from './map-island'
import { PlaceLayer } from './map-place'

// Выбор на карте для правки: второй узел линии, новое место узла — дорожка и столбец — или новый участок серой зоны.
// node — узел правки, у участка — id зоны.
export interface MapPick {
  kind: 'connect' | 'move' | 'span'
  node: string
}

// Новое место узла: дорожка и поле `at`; ряд на другой дорожке сервер снимает сам.
export interface MapPlace {
  lane: string
  at: number
}

interface MapPickingProps {
  map: XpmMap
  model: Model | null
  layout: MapLayout | null
  pick: MapPick | null | undefined
  onConnect: ((from: string, to: string) => void) | undefined
  onMove: ((node: string, place: MapPlace) => void) | undefined
  onSpan: ((zone: string, span: ZoneSpan) => void) | undefined
  onCancel: (() => void) | undefined
  // Холст: в режиме «Соединить» фокус — на знаке, от которого ведут линию.
  sheet: RefObject<HTMLElement | null>
}

const linked = (map: XpmMap, from: string, to: string) =>
  (map.links ?? []).some((link) => link.from === from && link.to === to)

// «Соединить» и «Перенести» у знака и «Изменить участок» у серой зоны: строка режима называет, что выбрать, выбирают
// нажатием или стрелками и Enter, Esc и «Отмена» выходят. mode — в строку режима, select — вместо выбора знака на
// карте, layers — на лист карты.
export function useMapPicking({
  map,
  model,
  layout,
  pick,
  onConnect,
  onMove,
  onSpan,
  onCancel,
  sheet,
}: MapPickingProps) {
  const [place, setPlace] = useState<{ cell: Cell | null; byKey: boolean }>({
    cell: null,
    byKey: false,
  })
  // Второй узел, с которым такая линия уже есть: режим остаётся и говорит выбрать другой.
  const [taken, setTaken] = useState<string | null>(null)
  // Первая точка нового участка: её место отмечено, второе нажатие по ней снимает выбор.
  const [first, setFirst] = useState<string | null>(null)
  const [shown, setShown] = useState(pick)
  if (pick !== shown) {
    setShown(pick)
    setTaken(null)
    setFirst(null)
    setPlace({ cell: null, byKey: true })
  }

  const from = pick?.kind === 'connect' ? pick.node : null
  // Раскладка карты бывает готова позже режима: тогда фокус встаёт на знак, когда он появится. Знак, на который
  // фокус увели стрелками, новая раскладка не сбивает.
  useLayoutEffect(() => {
    if (from === null || layout === null || document.activeElement?.closest('[data-node]')) return
    const node = [...(sheet.current?.querySelectorAll<HTMLElement>('[data-node]') ?? [])].find(
      (element) => element.dataset.node === from,
    )
    node?.querySelector<HTMLElement>('.xpm-sign')?.focus()
  }, [from, sheet, layout])

  if (!pick || !onCancel) return { mode: null, select: null, layers: null }

  if (pick.kind === 'connect') {
    const select: Select = (selection) => {
      if (selection?.kind !== 'node' || selection.id === pick.node) return
      if (linked(map, pick.node, selection.id)) {
        setTaken(selection.id)
        return
      }
      onConnect?.(pick.node, selection.id)
    }
    const text = t(
      taken === null
        ? 'karta.pravka-karty.mode-connect.status'
        : 'karta.pravka-karty.link-exists.status',
    )
    return { mode: { text, onCancel } satisfies IslandMode, select, layers: null }
  }

  if (pick.kind === 'span') {
    const text = t(
      first === null
        ? 'karta.pravka-karty.mode-zone-first.status'
        : 'karta.pravka-karty.mode-zone.status',
    )
    const choose = (point: string) => {
      if (first === null || first === point) setFirst(first === null ? point : null)
      else if (model && layout) onSpan?.(pick.node, zoneSpan(model, layout, first, point))
    }
    return {
      mode: { text, onCancel } satisfies IslandMode,
      select: null,
      layers: layout && (
        <ZonePick
          layout={layout}
          first={first}
          cell={place.cell}
          byKey={place.byKey}
          label={text}
          onCell={(cell, byKey) => setPlace({ cell, byKey })}
          onPick={choose}
          onCancel={onCancel}
        />
      ),
    }
  }

  const own = map.nodes.find(({ id }) => id === pick.node)
  const text = t('karta.pravka-karty.mode-move.status')
  const drop = (cell: Cell) => {
    if (own) onMove?.(own.id, movedTo(map, own, cell))
  }
  return {
    mode: { text, onCancel } satisfies IslandMode,
    select: null,
    layers: layout && model && own && (
      <PlaceLayer
        cells={freeCells(model, layout)}
        layout={layout}
        cell={place.cell}
        byKey={place.byKey}
        label={text}
        onCell={(cell, byKey) => setPlace({ cell, byKey })}
        onPick={drop}
        onCancel={onCancel}
      />
    ),
  }
}
