import { type RefObject, useId, useLayoutEffect, useRef, useState } from 'react'
import { nextNodeId, type XpmMap } from '@/entities/xpm-map'
import { AddMenu, type NewKind, type NewNode } from '@/features/xpm-add-element'
import { t } from '@/shared/i18n'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { layoutColumns } from '../lib/columns'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { atFor, type Cell, cellBeside, freeCells } from '../lib/place'
import type { MapSelection, Select } from '../model/selection'
import type { IslandMode } from './map-island'
import { NoticeAtSign, type SignNotice } from './map-notice'
import { NewNodeField, PlaceLayer } from './map-place'

// Сначала место — или сразу поле имени, когда новый узел встаёт рядом с выбранным.
type Adding =
  | { step: 'place'; kind: NewKind; cell: Cell | null; byKey: boolean }
  | { step: 'name'; kind: NewKind; cell: Cell }

interface MapAddingProps {
  map: XpmMap
  model: Model | null
  layout: MapLayout | null
  selected: MapSelection | null
  onSelect: Select
  onAdd: ((node: NewNode) => Promise<string | null>) | undefined
  notice: SignNotice | null | undefined
  // Холст, в котором новый знак берёт фокус.
  sheet: RefObject<HTMLElement | null>
}

// Добавление узла: «Добавить» в группе правки островка, выбор места, поле имени и сообщение у знака, если правку не
// записали. menu — в группу правки, mode — строка режима, layers — на лист карты.
export function useMapAdding({
  map,
  model,
  layout,
  selected,
  onSelect,
  onAdd,
  notice,
  sheet,
}: MapAddingProps) {
  const [adding, setAdding] = useState<Adding | null>(null)
  // Знак последнего добавленного узла: у него сообщение, если правку не записали.
  const [spot, setSpot] = useState<string | null>(null)
  // Что сделать с новым знаком, когда он появится на карте: взять фокус, выбрать — справа его панель.
  const next = useRef<{ id: string; focus: boolean; select: boolean } | null>(null)
  const addId = useId()
  const cover = useSidePanelCover()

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

  const pick = (kind: NewKind, byKey: boolean) => {
    if (!layout || !model) return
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

  const text = t('karta.pravka-karty.mode-place.status')
  const mode: IslandMode | null = adding?.step === 'place' ? { text, onCancel: cancel } : null
  return {
    menu: onAdd && <AddMenu buttonId={addId} onPick={pick} />,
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
            cover={cover}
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
        {notice && spot !== null && <NoticeAtSign notice={notice} node={spot} layout={layout} />}
      </>
    ),
  }
}
