import { type RefObject, useLayoutEffect, useRef, useState } from 'react'
import { UNIT } from '../lib/geometry'
import { FIELD_X, FIELD_Y } from '../lib/zoom'
import { type MomentSlice, placeNotes, type Rect, type Spot } from '../model/slice'
import { followZoom } from './follow-zoom'
import './slice-layer.css'

// Кольцо — 0,85 d, на экране не меньше 10 px. Подписей нет, пока d на экране меньше 14 px: рядом со знаком их не прочитать.
const RING = 0.85 * UNIT
const RING_MIN = 10
const NOTES_FROM = 14 / UNIT

const scaled = (value: number, shift = 0) => `calc(${value}px * var(--band-z) + ${shift}px)`

// Прокрутка мест обычно не меняет: тот же набор — без новой отрисовки.
const same = (a: readonly (Spot | null)[], b: readonly (Spot | null)[]) =>
  JSON.stringify(a) === JSON.stringify(b)

// Что подпись не закрывает — текст листа и знаки, в px карты на 100 %.
function sheetText(paper: HTMLElement, zoom: number): Rect[] {
  const sheet = paper.getBoundingClientRect()
  const local = (rect: DOMRect): Rect => [
    (rect.left - sheet.left) / zoom,
    (rect.top - sheet.top) / zoom,
    (rect.right - sheet.left) / zoom,
    (rect.bottom - sheet.top) / zoom,
  ]
  const boxes: Rect[] = []
  const range = document.createRange()
  // все узлы, а не только текст: обход с SHOW_TEXT в happy-dom тестов не заходит в элементы
  const walker = document.createTreeWalker(paper, NodeFilter.SHOW_ALL)
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.nodeType !== Node.TEXT_NODE || !text.nodeValue?.trim()) continue
    range.selectNodeContents(text)
    for (const rect of range.getClientRects()) if (rect.width > 0.5) boxes.push(local(rect))
  }
  for (const sign of paper.querySelectorAll('.xpm-sign'))
    boxes.push(local(sign.getBoundingClientRect()))
  return boxes
}

interface SliceLayerProps {
  slice: MomentSlice
  zoom: number
  frame: RefObject<HTMLElement | null>
  sheet: RefObject<HTMLElement | null>
  cover: number
  // Размер листа в px на 100 %: слой — во всё содержимое окна.
  width: number
  height: number
}

// Срез момента у выбранного знака: столбец знака янтарной полосой во всю высоту карты, знаки столбца — в кольце, у каждого
// подпись, как он связан с выбранным.
export function SliceLayer({ slice, zoom, frame, sheet, cover, width, height }: SliceLayerProps) {
  const layer = useRef<HTMLDivElement>(null)
  const notes = useRef<(HTMLElement | null)[]>([])
  const [spots, setSpots] = useState<readonly (Spot | null)[]>([])

  useLayoutEffect(() => {
    const own = layer.current
    // Ref окна React ставит после эффектов вложенных слоёв: на первом показе со срезом окно — родитель слоя.
    const node = frame.current ?? own?.parentElement
    const paper = sheet.current
    if (!node || !own || !paper) return
    let shown = zoom
    let busy: Rect[] | null = null
    const place = () => {
      if (shown < NOTES_FROM) {
        setSpots((old) => (old.length === 0 ? old : []))
        return
      }
      busy ??= sheetText(paper, shown)
      const sizes = slice.rings.map((ring, index) => {
        const note = notes.current[index]
        return ring.note && note ? { w: note.offsetWidth, h: note.offsetHeight } : null
      })
      const view = { left: node.scrollLeft, right: node.scrollLeft + node.clientWidth - cover }
      const next = placeNotes(slice.rings, sizes, busy, view, {
        x: FIELD_X,
        y: FIELD_Y,
        zoom: shown,
      })
      setSpots((old) => (same(old, next) ? old : next))
    }
    // подписи — на экранном расстоянии от колец: в плавном переходе их места пересчитываются с каждым кадром
    const stop = followZoom(paper, zoom, (value) => {
      shown = value
      own.style.setProperty('--band-z', String(value))
      place()
    })
    const off = new AbortController()
    node.addEventListener('scroll', place, { passive: true, signal: off.signal })
    window.addEventListener('resize', place, { signal: off.signal })
    return () => {
      off.abort()
      stop()
    }
  }, [slice, zoom, cover, frame, sheet])

  const ring = `max(${RING_MIN}px, ${RING}px * var(--band-z))`
  return (
    <div
      ref={layer}
      className="xpm-slice"
      style={{ width: scaled(width, 2 * FIELD_X), height: scaled(height, 2 * FIELD_Y) }}
    >
      <div
        className="xpm-slice-column"
        data-window={slice.window || undefined}
        style={{
          left: scaled(slice.x0, FIELD_X),
          width: scaled(slice.x1 - slice.x0),
          top: FIELD_Y,
          height: scaled(slice.depth),
        }}
      >
        {slice.tag && <span className="xpm-slice-tag">{slice.tag}</span>}
      </div>
      {slice.rings.map(({ id, x, y, kind }) => (
        <span
          key={id}
          className="xpm-slice-ring"
          aria-hidden="true"
          data-kind={kind}
          style={{
            left: `calc(${FIELD_X}px + ${x}px * var(--band-z) - ${ring})`,
            top: `calc(${FIELD_Y}px + ${y}px * var(--band-z) - ${ring})`,
            width: `calc(2 * ${ring})`,
            height: `calc(2 * ${ring})`,
          }}
        />
      ))}
      {slice.rings.map(({ id, kind, note, full }, index) => {
        const spot = spots[index]
        return (
          note && (
            <span
              key={id}
              ref={(item) => {
                notes.current[index] = item
              }}
              className="xpm-slice-note"
              data-kind={kind}
              data-placed={spot ? '' : undefined}
              data-tip={full || undefined}
              style={
                spot
                  ? {
                      left: scaled(spot.x, FIELD_X + spot.dx),
                      top: scaled(spot.y, FIELD_Y + spot.dy),
                    }
                  : undefined
              }
            >
              {/* у кольца — краткая строка; чтецу — полная, и тогда, когда места подписи не нашлось */}
              <span aria-hidden="true">{note}</span>
              <span className="sr-only">{full || note}</span>
            </span>
          )
        )
      })}
    </div>
  )
}
