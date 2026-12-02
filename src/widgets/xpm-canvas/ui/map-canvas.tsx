import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import type { NewNode } from '@/features/xpm-add-element'
import { need } from '../lib/access'
import { type Size, UNIT } from '../lib/geometry'
import { layoutMap, type MapLayout } from '../lib/layout'
import { measureTexts } from '../lib/measure'
import { buildModel, type Model } from '../lib/model'
import type { MapSelection, Select } from '../model/selection'
import { LaneColumn } from './lane-column'
import { useMapAdding } from './map-adding'
import type { IslandMode, IslandTool } from './map-island'
import type { SignNotice } from './map-notice'
import { MapPlate } from './map-plate'
import { MapSheet } from './map-sheet'
import { MapWindow } from './map-window'
import { MeasureLayer } from './measure-layer'
import './map-canvas.css'

interface MapCanvasProps {
  name: string
  map: XpmMap
  selected: MapSelection | null
  onSelect: Select
  // Островок от страницы: группа правки карты, кнопки сведений — виды панели справа — и строка режима.
  edit?: ReactNode
  tools?: readonly IslandTool[] | undefined
  mode?: IslandMode | null | undefined
  // Табличка паспорта под дорожками открывает описание карты; без обработчика таблички нет.
  onPassport?: (() => void) | undefined
  // Запись нового узла: его номер или null, если правку не записали. Нет — «Добавить» нет.
  onAdd?: ((node: NewNode) => Promise<string | null>) | undefined
  // Сообщение у знака нового узла, правку которого не записали.
  notice?: SignNotice | null | undefined
}

// Табличка — под дорожками, на полшага ниже.
const PLATE_GAP = UNIT / 2

// Холст карты: тексты меряет браузер, по их размерам строится раскладка. Что выбрано, решает страница.
export function MapCanvas({
  name,
  map,
  selected,
  onSelect,
  edit,
  tools,
  mode,
  onPassport,
  onAdd,
  notice,
}: MapCanvasProps) {
  const root = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [laid, setLaid] = useState<Laid | null>(null)
  const add = useMapAdding({
    map,
    model: laid?.model ?? null,
    layout: laid?.layout ?? null,
    selected,
    onSelect,
    onAdd,
    notice,
    sheet: root,
  })
  const [plate, setPlate] = useState<readonly [number, number]>([0, 0])

  useLayoutEffect(() => {
    const texts = need(layer.current)
    let last = ''
    // Шрифт загрузился или текст стал крупнее — размеры другие, и карта раскладывается заново.
    const update = () => {
      const sizes = measureTexts(texts)
      const print = JSON.stringify([...sizes])
      if (print === last) return
      last = print
      setLaid(layOut(map, sizes))
    }
    update()
    const observer = new ResizeObserver(update)
    for (const text of texts.children) observer.observe(text)
    return () => observer.disconnect()
  }, [map])

  const top = (laid?.layout?.height ?? 0) * UNIT + PLATE_GAP
  return (
    <div ref={root} className="xpm-map">
      <MeasureLayer ref={layer} model={buildModel(map)} />
      {laid?.layout && (
        <MapWindow
          name={name}
          width={Math.max(laid.layout.width * UNIT, onPassport ? plate[0] : 0)}
          height={onPassport ? top + plate[1] : laid.layout.height * UNIT}
          edit={
            add.menu ? (
              <>
                {add.menu}
                {edit}
              </>
            ) : (
              edit
            )
          }
          tools={tools}
          mode={add.mode ?? mode}
          onClear={() => onSelect(null)}
          onLine={(id) => onSelect({ kind: 'link', id })}
        >
          <MapSheet
            model={laid.model}
            layout={laid.layout}
            selected={selected}
            onSelect={onSelect}
          />
          <LaneColumn
            lanes={laid.model.lanes}
            places={laid.layout.lanes}
            selected={selected}
            onSelect={onSelect}
          />
          {add.layers}
          {onPassport && (
            <MapPlate
              passport={map.map}
              top={top}
              onOpen={onPassport}
              onSize={(width, height) =>
                setPlate((old) => (old[0] === width && old[1] === height ? old : [width, height]))
              }
            />
          )}
        </MapWindow>
      )}
      {laid?.message && (
        <p role="status" className="xpm-message">
          {laid.message}
        </p>
      )}
    </div>
  )
}

// Разложенная карта: раскладка и модель всегда от одной карты. message — почему на холсте чего-то нет.
interface Laid {
  model: Model
  layout: MapLayout | null
  message: string
}

const EMPTY =
  'Здесь появится карта процесса. Расскажите о процессе агенту или добавьте первую дорожку'

function layOut(map: XpmMap, sizes: ReadonlyMap<string, Size>): Laid {
  const model = buildModel(map)
  try {
    const layout = layoutMap(map, (key) => sizes.get(key) ?? [0, 0])
    const missed = layout.missed.map(({ from, to }) => `${from} → ${to}`).join(', ')
    if (map.nodes.length === 0) return { model, layout, message: EMPTY }
    return { model, layout, message: missed && `Этим линиям на карте нет места: ${missed}` }
  } catch (error) {
    return { model, layout: null, message: `Карта не разложилась. ${String(error)}` }
  }
}
