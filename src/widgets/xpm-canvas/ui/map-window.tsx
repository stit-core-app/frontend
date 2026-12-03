import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { subscribeOnlyMap, useOnlyMapStep } from '@/shared/lib'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { need } from '../lib/access'
import { UNIT } from '../lib/geometry'
import { MapView } from '../lib/view'
import { FIELD_X, FIELD_Y, ZOOM_START } from '../lib/zoom'
import type { MomentSlice } from '../model/slice'
import type { StageMarks } from '../model/stages'
import { nudge } from '../model/zone-spot'
import { type IslandMode, type IslandTool, MapIsland } from './map-island'
import { SliceLayer } from './slice-layer'
import { StageBand } from './stage-band'
import { type MapSpot, SPOT_CAP, ZoneSpotLayer } from './zone-spot'

// Поле до края видимой части, когда место выходит в неё.
const MARGIN = 24

interface MapWindowProps {
  name: string
  // Размер карты в пикселях на 100 %.
  width: number
  height: number
  edit?: ReactNode
  tools?: readonly IslandTool[] | undefined
  details?: ReactNode
  mode?: IslandMode | null | undefined
  // Этапы карты — для полосы этапов у верха окна.
  stages?: StageMarks | undefined
  // Место справа в ряду полосы этапов, занятое плашкой фильтра.
  bandRoom?: number | undefined
  // Срез момента у выбранного знака.
  slice?: MomentSlice | null | undefined
  // Место выбранной зоны: рамка и ярлык.
  spot?: MapSpot | null | undefined
  onClear: () => void
  onLine: (id: string) => void
  children: ReactNode
}

// Окно карты: прокрутка, перетаскивание, масштаб и островок. Обработчики указателя, колеса и клавиш вешает
// MapView: колесо с Ctrl отменяет масштаб страницы, а пассивный обработчик React этого не может.
export function MapWindow({
  name,
  width,
  height,
  edit,
  tools,
  details,
  mode,
  stages,
  bandRoom,
  slice,
  spot,
  onClear,
  onLine,
  children,
}: MapWindowProps) {
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const sizer = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<MapView>(null)
  const [zoom, setZoom] = useState<number>(ZOOM_START)
  const clear = useEffectEvent(onClear)
  const pick = useEffectEvent(onLine)
  const cover = useSidePanelCover()

  useLayoutEffect(() => {
    const opened = new MapView(
      {
        root: need(root.current),
        frame: need(frame.current),
        sizer: need(sizer.current),
        stage: need(stage.current),
      },
      { onZoom: setZoom, onClear: () => clear(), onLine: (id) => pick(id) },
    )
    view.current = opened
    return () => opened.close()
  }, [])

  useLayoutEffect(() => {
    need(view.current).resize(width, height)
  }, [width, height])

  useLayoutEffect(() => {
    need(view.current).cover(cover)
  }, [cover])

  // Выбрали зону, а её не видно целиком с ярлыком, — карта едет к ней ровно на недостающее, масштаб прежний. Снова —
  // когда панель справа закрыла часть окна, но не от смены масштаба. Здесь, а не в слое места: на первом показе вид
  // ставится после эффектов вложенных слоёв.
  const place = useEffectEvent((box: readonly number[], under: number) => {
    const node = need(frame.current)
    const seen = [
      node.scrollLeft,
      node.scrollTop,
      node.scrollLeft + node.clientWidth - under,
      node.scrollTop + node.clientHeight,
    ] as const
    const [left = 0, top = 0, right = 0, bottom = 0] = box.map((value) => value * UNIT * zoom)
    const area = [
      FIELD_X + left,
      FIELD_Y + top - SPOT_CAP,
      FIELD_X + right,
      FIELD_Y + bottom,
    ] as const
    const [dx, dy] = nudge(seen, area, MARGIN)
    if (dx !== 0 || dy !== 0) need(view.current).bring(dx, dy)
  })
  const zone = spot?.box
  useLayoutEffect(() => {
    if (zone) place(zone, cover)
  }, [zone, cover])

  // «Только карта» ставит лист во всё окно и возвращает обратно: начало окна сдвигается, прокрутка — на ту же
  // величину, и карта стоит на месте; островок отступает на тот же сдвиг и тоже стоит. Где окно было, слушатель
  // запоминает до новой раскладки.
  const step = useOnlyMapStep()
  const before = useRef<{ x: number; y: number } | null>(null)
  const shift = useRef(0)
  useLayoutEffect(
    () =>
      subscribeOnlyMap(() => {
        const { left, top } = need(frame.current).getBoundingClientRect()
        before.current ??= { x: left, y: top }
      }),
    [],
  )
  useLayoutEffect(() => {
    const was = before.current
    before.current = null
    // Раскладка меняется на входе и в конце выхода, в остальных шагах лист на месте.
    if (!was || (step !== 'in' && step !== 'off')) return
    const node = need(frame.current)
    const { left, top } = node.getBoundingClientRect()
    node.scrollLeft += left - was.x
    node.scrollTop += top - was.y
    shift.current += was.x - left
    need(root.current).style.setProperty('--window-shift', `${shift.current}px`)
  }, [step])

  return (
    <div ref={root}>
      <section
        ref={frame}
        className="xpm-window"
        aria-roledescription="карта процесса"
        aria-label={name}
        tabIndex={-1}
      >
        <div ref={sizer} className="xpm-sizer">
          <div
            ref={stage}
            className="xpm-stage"
            style={{ left: FIELD_X, top: FIELD_Y, width, height }}
          >
            {children}
          </div>
        </div>
        {stages && (
          <StageBand
            marks={stages}
            zoom={zoom}
            frame={frame}
            sheet={stage}
            cover={cover}
            width={width}
            height={height}
            marked={slice?.stage}
            taken={bandRoom}
          />
        )}
        {slice && (
          <SliceLayer
            slice={slice}
            zoom={zoom}
            frame={frame}
            sheet={stage}
            cover={cover}
            width={width}
            height={height}
          />
        )}
        {spot && (
          <ZoneSpotLayer
            spot={spot}
            zoom={zoom}
            sheet={stage}
            width={width}
            height={height}
            onClose={onClear}
          />
        )}
      </section>
      <MapIsland
        zoom={zoom}
        cover={cover}
        edit={edit}
        info={tools}
        details={details}
        mode={mode}
        onWhole={() => need(view.current).whole()}
      />
    </div>
  )
}
