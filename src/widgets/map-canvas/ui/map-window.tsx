import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { need } from '../lib/access'
import { MapView } from '../lib/view'
import { FIELD_X, FIELD_Y, ZOOM_START } from '../lib/zoom'
import { ZoomToolbar } from './zoom-toolbar'

interface MapWindowProps {
  name: string
  // Размер карты в пикселях на 100 %.
  width: number
  height: number
  onClear: () => void
  children: ReactNode
}

// Окно карты: прокрутка, перетаскивание, масштаб и панель вида. Обработчики указателя, колеса и клавиш вешает
// MapView: колесо с Ctrl отменяет масштаб страницы, а пассивный обработчик React этого не может.
export function MapWindow({ name, width, height, onClear, children }: MapWindowProps) {
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const sizer = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<MapView>(null)
  const [zoom, setZoom] = useState<number>(ZOOM_START)
  const clear = useEffectEvent(onClear)

  useLayoutEffect(() => {
    const opened = new MapView(
      {
        root: need(root.current),
        frame: need(frame.current),
        sizer: need(sizer.current),
        stage: need(stage.current),
      },
      { onZoom: setZoom, onClear: () => clear() },
    )
    view.current = opened
    return () => opened.close()
  }, [])

  useLayoutEffect(() => {
    need(view.current).resize(width, height)
  }, [width, height])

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
      </section>
      <div className="xpm-dock">
        <ZoomToolbar
          zoom={zoom}
          onStep={(direction) => need(view.current).step(direction)}
          onWhole={() => need(view.current).whole()}
        />
      </div>
    </div>
  )
}
