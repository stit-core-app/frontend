import { type RefObject, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeDraft, ChangeResult } from '@/entities/change'
import { nextNodeId, type XpmMap } from '@/entities/xpm-map'
import {
  type AddKind,
  AddMenu,
  addedNodeId,
  barrierDraft,
  corridorDraft,
  type NewKind,
  type NewNode,
  stageDraft,
  zoneDraft,
} from '@/features/xpm-add-element'
import { t } from '@/shared/i18n'
import { invariant } from '@/shared/lib'
import { get, need } from '../lib/access'
import { addReasons, zoneSpan } from '../lib/add-rules'
import { layoutColumns } from '../lib/columns'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { atFor, type Cell, cellBeside, freeCells } from '../lib/place'
import type { MapSelection, Select } from '../model/selection'
import { besideSign, EventCard, overColumn, TextCard, ZonePick } from './map-adding-more'
import type { IslandMode } from './map-island'
import { NoticeAtSign, type SignNotice } from './map-notice'
import { NewNodeField, PlaceLayer } from './map-place'

// Узел: сначала место — или сразу поле имени, когда новый узел встаёт рядом с выбранным. Барьер, этап и коридор —
// поле у выбранного узла; серая зона — выбор первой и последней точки участка.
type Adding =
  | { step: 'place'; kind: NewKind; cell: Cell | null; byKey: boolean }
  | { step: 'name'; kind: NewKind; cell: Cell }
  | { step: 'barrier' | 'stage' | 'corridor'; node: string }
  | { step: 'zone'; first: string | null; cell: Cell | null; byKey: boolean }

interface MapAddingProps {
  map: XpmMap
  slug: string
  model: Model | null
  layout: MapLayout | null
  selected: MapSelection | null
  onSelect: Select
  onAdd: ((node: NewNode) => Promise<string | null>) | undefined
  // Запись барьера, этапа, серой зоны и коридора: итог правки или null, если её не записали.
  onRecord: ((draft: ChangeDraft) => Promise<ChangeResult | null>) | undefined
  notice: SignNotice | null | undefined
  // Холст, в котором новый знак берёт фокус.
  sheet: RefObject<HTMLElement | null>
}

// Добавление узла: «Добавить» в группе правки островка, выбор места, поле имени и сообщение у знака, если правку не
// записали. menu — в группу правки, mode — строка режима, layers — на лист карты.
export function useMapAdding({
  map,
  slug,
  model,
  layout,
  selected,
  onSelect,
  onAdd,
  onRecord,
  notice,
  sheet,
}: MapAddingProps) {
  const [adding, setAdding] = useState<Adding | null>(null)
  // Знак последнего добавленного узла: у него сообщение, если правку не записали.
  const [spot, setSpot] = useState<string | null>(null)
  // Что сделать с новым знаком, когда он появится на карте: взять фокус, выбрать — справа его панель.
  const next = useRef<{ id: string; focus: boolean; select: boolean } | null>(null)
  const addId = useId()

  useLayoutEffect(() => {
    const wanted = next.current
    if (!wanted) return
    const node = [...(sheet.current?.querySelectorAll<HTMLElement>('[data-node]') ?? [])].find(
      (element) => element.dataset.node === wanted.id,
    )
    const sign = node?.querySelector<HTMLElement>('.xpm-sign')
    if (!sign) return
    next.current = null
    if (wanted.focus) sign.focus()
    if (wanted.select) onSelect({ kind: 'node', id: wanted.id })
  })

  const cancel = () => {
    setAdding(null)
    document.getElementById(addId)?.focus()
  }

  const pick = (kind: AddKind, byKey: boolean) => {
    if (!layout || !model) return
    if (kind === 'zone') {
      setAdding({ step: 'zone', first: null, cell: null, byKey })
      return
    }
    if (kind === 'barrier' || kind === 'stage' || kind === 'corridor') {
      // Пункт доступен, только когда выбран нужный узел: причину недоступного даёт addReasons.
      setAdding({ step: kind, node: need(selected?.kind === 'node' ? selected.id : undefined) })
      return
    }
    const own =
      selected?.kind === 'node' ? map.nodes.find(({ id }) => id === selected.id) : undefined
    const column = own && layoutColumns(model).get(own.id)
    const beside =
      own && column !== undefined ? cellBeside(freeCells(model, layout), own.lane, column) : null
    setAdding(
      beside ? { step: 'name', kind, cell: beside } : { step: 'place', kind, cell: null, byKey },
    )
  }

  const save = (name: string, blur: boolean) => {
    if (adding?.step !== 'name' || !onAdd) return
    const { kind, cell } = adding
    const id = nextNodeId(map.nodes, kind)
    const at = atFor(map, { id, type: kind, lane: cell.lane, name }, cell.column)
    // Как в демо: триггер и событие после записи выбраны — справа их панель, точка — нет. Фокус новый знак берёт
    // после Enter; ушли из поля — фокус там, куда ушли.
    const after = { focus: !blur, select: kind !== 'point' }
    const follow = after.focus || after.select
    setAdding(null)
    setSpot(id)
    if (follow) next.current = { id, ...after }
    void onAdd({ type: kind, lane: cell.lane, at, name }).then((saved) => {
      // Номер выдаёт сервер; у него он бывает больше — он помнит номера удалённых узлов.
      if (saved === null || saved === id) return
      setSpot(saved)
      if (follow) next.current = { id: saved, ...after }
    })
  }

  // Правка у выбранного узла: сообщение о незаписанной — у его знака, фокус после Enter — снова на нём.
  const record = (node: string, draft: ChangeDraft, blur: boolean) => {
    invariant(onRecord, 'у «Добавить» нет записи правки')
    setAdding(null)
    setSpot(node)
    if (!blur) next.current = { id: node, focus: true, select: false }
    return onRecord(draft)
  }

  // Новая серая зона выбрана — справа её разбор; фокус — на «Добавить», откуда начали.
  const saveZone = (first: string, last: string) => {
    const span = zoneSpan(need(model), need(layout), first, last)
    void record(span.from, zoneDraft(slug, span), true).then((result) => {
      const id = addedNodeId(result)
      if (id !== null) onSelect({ kind: 'zone', id })
    })
    cancel()
  }

  // Новый коридор выбран — справа его панель; фокус — снова на событии, с которого он начался.
  const saveCorridor = async (from: string, event: string) => {
    const id = addedNodeId(await record(from, corridorDraft(slug, from, event), false))
    if (id !== null) onSelect({ kind: 'corridor', id })
  }

  const drop = (blur: boolean) => (blur ? setAdding(null) : cancel())
  const text = t('karta.pravka-karty.mode-place.status')
  const zoneText = t(
    adding?.step === 'zone' && adding.first !== null
      ? 'karta.pravka-karty.mode-zone.status'
      : 'karta.pravka-karty.mode-zone-first.status',
  )
  const mode: IslandMode | null =
    adding?.step === 'place'
      ? { text, onCancel: cancel }
      : adding?.step === 'zone'
        ? { text: zoneText, onCancel: cancel }
        : null
  return {
    menu: onAdd && (
      <AddMenu
        buttonId={addId}
        onPick={pick}
        reasons={layout && model ? addReasons(model, layout, selected) : undefined}
      />
    ),
    mode,
    layers: layout && model && (
      <>
        {adding?.step === 'place' && (
          <PlaceLayer
            cells={freeCells(model, layout)}
            layout={layout}
            cell={adding.cell}
            byKey={adding.byKey}
            label={text}
            onCell={(cell, byKey) =>
              setAdding((now) => (now?.step === 'place' ? { ...now, cell, byKey } : now))
            }
            onPick={(cell) => setAdding({ step: 'name', kind: adding.kind, cell })}
            onCancel={cancel}
          />
        )}
        {adding?.step === 'name' && (
          <NewNodeField
            kind={adding.kind}
            cell={adding.cell}
            onSave={save}
            onDrop={(blur) => (blur ? setAdding(null) : cancel())}
          />
        )}
        {adding?.step === 'zone' && (
          <ZonePick
            layout={layout}
            first={adding.first}
            cell={adding.cell}
            byKey={adding.byKey}
            label={zoneText}
            onCell={(cell, byKey) => setAdding({ ...adding, cell, byKey })}
            onPick={(point) => {
              // Второе нажатие по первой точке снимает её выбор.
              if (adding.first === null || adding.first === point) {
                setAdding({ ...adding, first: adding.first === null ? point : null })
              } else saveZone(adding.first, point)
            }}
            onCancel={cancel}
          />
        )}
        {adding?.step === 'barrier' && (
          <TextCard
            at={besideSign(placeOf(layout, adding.node))}
            label="karta.pravka-karty.barrier-text.label"
            error="karta.pravka-karty.barrier-text.error"
            onSave={(text, blur) =>
              void record(
                adding.node,
                barrierDraft(slug, get(model.nodes, adding.node), text),
                blur,
              )
            }
            onDrop={drop}
          />
        )}
        {adding?.step === 'stage' && (
          <TextCard
            at={overColumn(placeOf(layout, adding.node))}
            label="karta.pravka-karty.stage-name.label"
            error="karta.pravka-karty.stage-name.error"
            onSave={(name, blur) =>
              void record(adding.node, stageDraft(slug, adding.node, name), blur)
            }
            onDrop={drop}
          />
        )}
        {adding?.step === 'corridor' && (
          <EventCard
            at={besideSign(placeOf(layout, adding.node))}
            events={map.nodes.filter(({ id, type }) => type === 'event' && id !== adding.node)}
            onSave={(event) => void saveCorridor(adding.node, event)}
            onDrop={drop}
          />
        )}
        {notice && spot !== null && <NoticeAtSign notice={notice} node={spot} layout={layout} />}
      </>
    ),
  }
}

const placeOf = (layout: MapLayout, id: string) =>
  need(layout.nodes.find((place) => place.node.id === id))
