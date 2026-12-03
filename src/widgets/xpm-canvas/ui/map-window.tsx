import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { need } from '../lib/access'
import { MapView } from '../lib/view'
import { FIELD_X, FIELD_Y, ZOOM_START } from '../lib/zoom'
import type { MomentSlice } from '../model/slice'
import type { StageMarks } from '../model/stages'
import { type IslandMode, type IslandTool, MapIsland } from './map-island'
import { SliceLayer } from './slice-layer'
import { StageBand } from './stage-band'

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
