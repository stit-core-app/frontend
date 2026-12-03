import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/shared/lib'
import { placeTip, type TipPlace } from './place'

// Подсказки кабинета вместо подсказок браузера (title). У элемента — data-tip с текстом: у кнопки имя, у недоступной
// причина. data-tip-place — «below» у шапки, «right» у левой панели и меню; data-tip-gap — отступ, если не 8;
// data-tip-open — подсказка есть и у раскрытой кнопки; data-tip-overflow — только когда текст не влез: у самой кнопки
// или у её части с data-tip-clip; data-tip-at="pointer" — у указателя и за ним (у линии карты нет одного места).
// Предок с data-tip-mute глушит подсказки внутри: карту тянут, она едет, в ней режим. Предок с data-tip-room — место
// подсказки (видимая часть карты, справа без data-tip-room-right px под панелью); колесо в нём гасит подсказку, как
// нажатие.
const DELAY = 400
// Сразу после другой подсказки следующая открывается без задержки: столько указатель идёт между кнопками.
const WARM = 300
// После нажатия подсказки нет, пока указатель не сдвинется больше чем на столько.
const SLOP = 4
const GAP = 8
// Клавиши, которыми человек сам ведёт фокус. Фокус после других клавиш и без клавиш ставит кабинет.
const MOVES = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])

interface Tip {
  target: HTMLElement
  text: string
  place: TipPlace
  gap: number
  open: boolean
  // Указатель — у подсказки data-tip-at.
  at: { x: number; y: number } | null
}

const tipOf = (node: EventTarget | null) =>
  node instanceof Element ? node.closest<HTMLElement>('[data-tip]') : null

// Текст сокращён многоточием: он шире своего места.
const clipped = (target: HTMLElement) => {
  const clip = target.querySelector<HTMLElement>('[data-tip-clip]') ?? target
  return clip.scrollWidth > clip.clientWidth
}

const atPointer = (target: HTMLElement) => target.dataset.tipAt === 'pointer'

function read(target: HTMLElement): Omit<Tip, 'open' | 'at'> | null {
  const { tip: text = '', tipPlace, tipGap } = target.dataset
  // У раскрытой кнопки подсказки нет: открытое говорит само за себя. Исключение — кнопка левой панели (data-tip-open).
  const expanded =
    target.getAttribute('aria-expanded') === 'true' && !target.hasAttribute('data-tip-open')
  if (text === '' || expanded || target.closest('[data-tip-mute]')) return null
  if (target.hasAttribute('data-tip-overflow') && !clipped(target)) return null
  const place = tipPlace === 'below' || tipPlace === 'right' ? tipPlace : 'above'
  return { target, text, place, gap: tipGap === undefined ? GAP : Number(tipGap) }
}

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer = 0
    // Чья подсказка видна и откуда: от указателя её уводит указатель, от фокуса — фокус.
    let shown: { target: HTMLElement; by: 'pointer' | 'focus' } | null = null
    let waiting: HTMLElement | null = null
    let closedAt = Number.NEGATIVE_INFINITY
    let hovered: HTMLElement | null = null
    // После нажатия: место нажатия и нажатый элемент — молчат, пока указатель не сдвинется и не уйдёт с него.
    let quiet: { x: number; y: number } | null = null
    let pressed: HTMLElement | null = null
    let moved = false
    let pointer = { x: 0, y: 0 }
    const off = new AbortController()
    const { signal } = off

    const close = () => {
      window.clearTimeout(timer)
      waiting = null
      if (!shown) return
      shown = null
      closedAt = Date.now()
      setTip((old) => old && { ...old, open: false })
    }
    const open = (target: HTMLElement, by: 'pointer' | 'focus') => {
      window.clearTimeout(timer)
      waiting = null
      const next = read(target)
      if (next === null) {
        close()
        return
      }
      shown = { target, by }
      setTip({ ...next, open: true, at: by === 'pointer' && atPointer(target) ? pointer : null })
    }
    const hover = (target: HTMLElement | null) => {
      if (target === hovered) return
      hovered = target
      if (waiting !== target) {
        window.clearTimeout(timer)
        waiting = null
      }
      if (shown?.by === 'pointer' && shown.target !== target) close()
      if (!target || quiet || target === pressed || target === shown?.target || target === waiting)
        return
      if (Date.now() - closedAt < WARM) {
        open(target, 'pointer')
        return
      }
      waiting = target
      timer = window.setTimeout(() => open(target, 'pointer'), DELAY)
    }

    document.addEventListener(
      'pointermove',
      (event) => {
        // Указатель сдвинулся после нажатия: то, что под ним, смотрим заново.
        if (quiet && Math.hypot(event.clientX - quiet.x, event.clientY - quiet.y) > SLOP) {
          quiet = null
          hovered = null
        }
        const target = tipOf(event.target)
        if (pressed && target !== pressed) pressed = null
        pointer = { x: event.clientX, y: event.clientY }
        hover(target)
        if (shown?.by === 'pointer' && shown.target === target && atPointer(target)) {
          setTip((old) => old && { ...old, at: pointer })
        }
      },
      { signal, passive: true },
    )
    // Колесо в месте с data-tip-room двигает то, над чем подсказка: она уходит, а новая ждёт сдвига указателя.
    document.addEventListener(
      'wheel',
      (event) => {
        if (!(event.target instanceof Element) || !event.target.closest('[data-tip-room]')) return
        close()
        quiet = pointer
        hovered = null
      },
      { signal, capture: true, passive: true },
    )
    // Указатель ушёл из окна.
    document.addEventListener(
      'pointerout',
      (event) => {
        if (event.relatedTarget === null) hover(null)
      },
      { signal, passive: true },
    )
    document.addEventListener(
      'pointerdown',
      (event) => {
        moved = false
        const target = tipOf(event.target)
        // Недоступная кнопка — исключение: нажатие сразу показывает причину.
        if (target?.getAttribute('aria-disabled') === 'true') {
          open(target, 'pointer')
          return
        }
        close()
        quiet = { x: event.clientX, y: event.clientY }
        pressed = target
        hovered = target
      },
      { signal, capture: true, passive: true },
    )
    document.addEventListener(
      'keydown',
      (event) => {
        moved = MOVES.has(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey
        if (event.key === 'Escape') close()
      },
      { signal, capture: true },
    )
    // С клавиатуры — сразу. Фокус, который поставил кабинет (Esc вернул его к кнопке, открылся экран), её не открывает.
    document.addEventListener(
      'focusin',
      (event) => {
        const target = tipOf(event.target)
        if (shown?.by === 'focus' && shown.target !== target) close()
        if (target && moved) open(target, 'focus')
        moved = false
      },
      { signal },
    )
    document.addEventListener(
      'focusout',
      () => {
        if (shown?.by === 'focus') close()
      },
      { signal },
    )
    return () => {
      window.clearTimeout(timer)
      off.abort()
    }
  }, [])

  // Лист прокрутили или окно сменило размер — открытая подсказка встаёт у элемента заново. Без открытой подсказки
  // прокрутку не слушаем: каждое её событие рисовало бы слой подсказок заново.
  const opened = tip?.open === true
  useEffect(() => {
    if (!opened) return
    const off = new AbortController()
    const follow = () => setTip((old) => old && { ...old })
    window.addEventListener('scroll', follow, { signal: off.signal, capture: true, passive: true })
    window.addEventListener('resize', follow, { signal: off.signal })
    return () => off.abort()
  }, [opened])

  useLayoutEffect(() => {
    const node = sheet.current
    if (!tip?.open || !node) return
    const { x, y } = placeTip(
      tip.at ? pointerBox(tip.at) : tip.target.getBoundingClientRect(),
      { width: node.offsetWidth, height: node.offsetHeight },
      tip.place,
      roomOf(tip.target),
      tip.gap,
    )
    // Место — transform: свойство translate у подсказки занято подъёмом на 4 px, как у меню.
    node.style.transform = `translate(${x}px, ${y}px)`
  }, [tip])

  // Уход — движением; без движения подсказка убирается сразу.
  useEffect(() => {
    const node = sheet.current
    if (!node || tip?.open !== false) return
    const gone = () => setTip((old) => (old?.open === false ? null : old))
    if (Number.parseFloat(getComputedStyle(node).transitionDuration) > 0) {
      node.addEventListener('transitionend', gone, { once: true })
    } else gone()
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div
      ref={sheet}
      role="tooltip"
      aria-hidden={tip.open ? undefined : true}
      className={cn(
        'fixed left-0 top-0 z-tooltip max-w-tooltip-max py-1 px-3 rounded-tag border border-subtle bg-raised shadow-overlay text-caption text-primary text-balance pointer-events-none',
        tip.open
          ? 'starting:opacity-0 starting:translate-y-[calc(var(--motionScale-translateSmall)*1px)] [transition:opacity_var(--motion-transition-popupEnter),translate_var(--motion-transition-popupEnter)]'
          : 'opacity-0 translate-y-[calc(var(--motionScale-translateSmall)*1px)] [transition:opacity_var(--motion-transition-popupExit),translate_var(--motion-transition-popupExit)]',
      )}
    >
      {tip.text}
    </div>,
    document.body,
  )
}

// Указатель как элемент: подсказка встаёт над ним и не закрывает его остриё, а под ним — не закрывает курсор.
const pointerBox = ({ x, y }: { x: number; y: number }) => ({
  left: x,
  right: x,
  top: y - 4,
  bottom: y + 16,
  width: 0,
  height: 20,
})

// Место подсказки: окно, а внутри data-tip-room — его часть в окне, без полосы справа под панелью.
function roomOf(target: HTMLElement) {
  const view = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
  const room = target.closest<HTMLElement>('[data-tip-room]')
  if (!room) return view
  const box = room.getBoundingClientRect()
  const left = Math.max(box.left, 0)
  const top = Math.max(box.top, 0)
  const right = Math.min(box.right - Number(room.dataset.tipRoomRight ?? 0), view.width)
  const bottom = Math.min(box.bottom, view.height)
  return { left, top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) }
}
