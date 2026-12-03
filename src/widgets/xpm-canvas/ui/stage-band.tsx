import { type RefObject, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { FIELD_X, FIELD_Y } from '../lib/zoom'
import { bandCuts, type StageMarks, stageBand } from '../model/stages'
import { followZoom } from './follow-zoom'
import './stage-band.css'

// Поле имени в отрезке: слева и справа.
const PAD = 8

interface Seen {
  on: boolean
  show: readonly boolean[]
  fit: readonly boolean[]
}

const same = (a: Seen, b: Seen) =>
  a.on === b.on && a.show.join() === b.show.join() && a.fit.join() === b.fit.join()

// Длина в px карты на 100 % — в px окна при масштабе, который сейчас на экране (--band-z), со сдвигом.
const scaled = (value: number, shift = 0) => `calc(${value}px * var(--band-z) + ${shift}px)`

interface StageBandProps {
  marks: StageMarks
  zoom: number
  // Окно карты: его прокрутка решает, видна ли полоса и чьи имена в ней стоят.
  frame: RefObject<HTMLElement | null>
  // Лист карты: в плавном переходе масштаб на нём (--map-z) меняется с каждым кадром, а zoom — уже конечный.
  sheet: RefObject<HTMLElement | null>
  // Ширина правой панели над окном: под ней имени не видно.
  cover: number
  // Размер листа в px на 100 %: слой — во всё содержимое окна, в нём полоса держится у верха при любой прокрутке.
  width: number
  height: number
  // Этап среза момента: его отрезок в полосе отмечен.
  marked?: string | null | undefined
  // Сколько справа в ряду полосы занято плашкой: имя этапа под неё не встаёт.
  taken?: number | undefined
}

// Полоса этапов: прилипает к верху окна карты, у этапов — границы во всю высоту карты. Имя этапа прилипает к левому
// краю окна и стоит только целиком. Видна, когда подпись этапа на карте не прочитать; чтецу этапы называет сама карта.
export function StageBand({
  marks,
  zoom,
  frame,
  sheet,
  cover,
  width,
  height,
  marked,
  taken = 0,
}: StageBandProps) {
  const layer = useRef<HTMLDivElement>(null)
  const names = useRef<(HTMLElement | null)[]>([])
  const [seen, setSeen] = useState<Seen>({ on: false, show: [], fit: [] })
  const cuts = bandCuts(marks, { x: 0, y: 0, zoom: 1 })
  // Масштаб окна — запасной, пока на листе нет своего: его смена полосу не пересобирает.
  const fallback = useEffectEvent(() => zoom)

  useLayoutEffect(() => {
    const own = layer.current
    // Ref окна React ставит после эффектов вложенных в него слоёв: при первом показе окно — родитель полосы.
    const node = frame.current ?? own?.parentElement
    const paper = sheet.current
    if (!node || !own || !paper) return
    let shown = fallback()
    // Ширины имён мерятся при сборке полосы: шрифт полосы — 12 px экрана при любом масштабе, и в прокрутке и масштабе
    // место имени считается без чтения раскладки.
    const widths = names.current.map((name) => name?.scrollWidth ?? 0)
    const look = () => {
      const view = {
        left: node.scrollLeft,
        top: node.scrollTop,
        right: node.scrollLeft + node.clientWidth - cover,
        bottom: node.scrollTop + node.clientHeight,
      }
      const at = { x: FIELD_X, y: FIELD_Y, zoom: shown }
      const band = stageBand(marks, at, view)
      const fit = bandCuts(marks, at).map(({ x0, x1 }, index) => {
        const room = Math.min(x1, view.right - taken) - Math.max(x0, view.left) - 2 * PAD
        return (widths[index] ?? 0) <= room + 0.5
      })
      const next = { on: band.on, show: band.show, fit }
      setSeen((old) => (same(old, next) ? old : next))
    }
    // Полоса и границы идут с картой и в плавном переходе. Сначала чтения окна, потом запись: раскладка между ними не
    // пересчитывается.
    const stop = followZoom(paper, shown, (value) => {
      shown = value
      look()
      own.style.setProperty('--band-z', String(value))
    })
    const off = new AbortController()
    node.addEventListener('scroll', look, { passive: true, signal: off.signal })
    window.addEventListener('resize', look, { signal: off.signal })
    return () => {
      off.abort()
      stop()
    }
  }, [marks, cover, taken, frame, sheet])

  if (cuts.length === 0) return null
  return (
    <div
      ref={layer}
      className="xpm-stages"
      aria-hidden="true"
      data-on={seen.on || undefined}
      style={{ width: scaled(width, 2 * FIELD_X), height: scaled(height, 2 * FIELD_Y) }}
    >
      {cuts
        .filter(({ edge }) => edge)
        .map(({ id, x0 }) => (
          <span
            key={id}
            className="xpm-stage-edge"
            style={{ left: scaled(x0, FIELD_X), top: FIELD_Y, height: scaled(marks.height) }}
          />
        ))}
      <div className="xpm-stage-band">
        {cuts.map(({ id, name, x0, x1 }, index) => (
          <span
            key={id}
            className="xpm-stage-cut"
            data-show={seen.show[index] || undefined}
            data-fit={seen.fit[index] || undefined}
            data-slice={id === marked || undefined}
            style={{ left: scaled(x0, FIELD_X), width: scaled(x1 - x0) }}
          >
            <span
              ref={(node) => {
                names.current[index] = node
              }}
              className="xpm-stage-cut-name"
              data-name={name}
              style={{ maxWidth: `max(0px, ${scaled(x1 - x0, -2 * PAD)})` }}
            />
          </span>
        ))}
      </div>
    </div>
  )
}
