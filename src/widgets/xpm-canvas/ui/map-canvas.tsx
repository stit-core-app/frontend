import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import type { NewNode } from '@/features/xpm-add-element'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { need } from '../lib/access'
import { type Size, UNIT } from '../lib/geometry'
import { isDetailsKey } from '../lib/keys'
import { type Level, layoutMap, type MapLayout } from '../lib/layout'
import { measureTexts } from '../lib/measure'
import { buildModel, type Model } from '../lib/model'
import type { MapSelection, Select } from '../model/selection'
import { stageMarks } from '../model/stages'
import { LaneColumn } from './lane-column'
import { useMapAdding } from './map-adding'
import { type IslandMode, IslandToggle, type IslandTool } from './map-island'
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

const DETAILS = (
  <>
    <path d="M4 15h16" />
    <path d="M4 5a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1z" />
    <path d="M4 20h12" />
  </>
)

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
  // Размеры текстов обоих видов: по ним смена вида раскладывает карту сразу, без нового замера.
  const sizes = useRef<ReadonlyMap<string, Size> | null>(null)
  const [level, setLevel] = useState<Level>('details')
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
  const lay = useEffectEvent((source: XpmMap, measured: ReadonlyMap<string, Size>) => {
    sizes.current = measured
    setLaid(layOut(source, measured, level))
  })

  useLayoutEffect(() => {
    const texts = need(layer.current)
    let last = ''
    // Шрифт ещё грузится — размеры текстов не те: карту раскладывают один раз, когда он загрузится, а до того —
    // «Карта открывается». Текст стал крупнее — размеры другие, и карта раскладывается заново.
    const fonts: FontFaceSet | undefined = document.fonts
    let ready = fonts?.status !== 'loading'
    let alive = true
    const update = () => {
      if (!ready) return
      const measured = measureTexts(texts)
      const print = JSON.stringify([...measured])
      if (print === last) return
      last = print
      lay(map, measured)
    }
    update()
    void fonts?.ready.then(() => {
      ready = true
      if (alive) update()
    })
    const observer = new ResizeObserver(update)
    for (const text of texts.children) observer.observe(text)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [map])

  // Раскладка не удалась — «Повторить» раскладывает заново с теми же размерами.
  const retry = () => {
    if (sizes.current) setLaid(layOut(map, sizes.current, level))
  }

  const flip = () => {
    const next = level === 'details' ? 'overview' : 'details'
    setLevel(next)
    if (sizes.current) setLaid(layOut(map, sizes.current, next))
  }

  // Клавиши «Подробностей» слушает весь холст: и окно карты, и островок.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!isDetailsKey(event, need(root.current))) return
    event.preventDefault()
    if (!event.repeat) flip()
  })
  useEffect(() => {
    const off = new AbortController()
    need(root.current).addEventListener('keydown', (event) => onKey(event), { signal: off.signal })
    return () => off.abort()
  }, [])

  // Смена вида — сразу: на её кадр переезд знаков и линий выключен, и стили с новыми местами считаются без него.
  // Правка карты в том же виде переезжает плавно.
  const shown = laid?.layout?.level ?? null
  const last = useRef<Level | null>(null)
  useLayoutEffect(() => {
    const was = last.current
    last.current = shown
    if (was === null || shown === null || was === shown) return
    const sheet = need(root.current)
    sheet.dataset.instant = ''
    sheet.getBoundingClientRect()
    delete sheet.dataset.instant
  }, [shown])

  // Табличка паспорта — только с подробностями.
  const passport = shown === 'details' ? onPassport : undefined
  const top = (laid?.layout?.height ?? 0) * UNIT + PLATE_GAP
  return (
    <div ref={root} className="xpm-map">
      <MeasureLayer ref={layer} model={buildModel(map)} />
      {laid?.layout && (
        <MapWindow
          name={name}
          width={Math.max(laid.layout.width * UNIT, passport ? plate[0] : 0)}
          height={passport ? top + plate[1] : laid.layout.height * UNIT}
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
          details={
            <IslandToggle
              label={t('karta.dvizhenie-po-karte.details-switch.label')}
              hint={t('karta.dvizhenie-po-karte.details-switch.tooltip')}
              keys="Control+Q Alt+Q"
              icon={DETAILS}
              pressed={level === 'details'}
              onToggle={flip}
            />
          }
          mode={add.mode ?? mode}
          stages={stageMarks(laid.layout, laid.model.stages)}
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
            brief={laid.layout.level === 'overview'}
          />
          {add.layers}
          {passport && (
            <MapPlate
              passport={map.map}
              top={top}
              onOpen={passport}
              onSize={(width, height) =>
                setPlate((old) => (old[0] === width && old[1] === height ? old : [width, height]))
              }
            />
          )}
        </MapWindow>
      )}
      {laid === null && (
        <p role="status" className="xpm-message">
          {t('karta.holst.loading-initial.status')}
        </p>
      )}
      {laid?.message && (
        <p role="status" className="xpm-message">
          {laid.message}
          {laid.layout === null && (
            <Button variant="tertiary" onClick={retry}>
              {t('karta.holst.retry.action')}
            </Button>
          )}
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

function layOut(map: XpmMap, sizes: ReadonlyMap<string, Size>, level: Level): Laid {
  const model = buildModel(map)
  try {
    const layout = layoutMap(map, (key) => sizes.get(key) ?? [0, 0], level)
    // Что раскладка ослабила, чтобы карта легла, — для разработчика и агента; человеку на холсте сказать нечего.
    if (layout.journal.length > 0) console.warn('Раскладка ослабила правила:', layout.journal)
    return { model, layout, message: map.nodes.length === 0 ? EMPTY : '' }
  } catch (error) {
    // Сбой, которого раскладка не ждала: человеку — причина словами реестра, разработчику — сама ошибка.
    console.error('Раскладка не удалась:', error)
    const reason = t('karta.holst.reason-layout-failed.label')
    return { model, layout: null, message: t('karta.holst.error-load.inline-message', { reason }) }
  }
}
