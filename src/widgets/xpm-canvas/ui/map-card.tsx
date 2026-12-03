import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { need } from '../lib/access'
import { cardWorthy } from '../lib/block'
import { type Model, nodeOf } from '../lib/model'
import { NodeCardBody } from './texts'
import './map-card.css'

// Через столько мс карточка встаёт; столько ждёт указатель, который ушёл и со знака, и с карточки.
const SHOW = 400
const LEAVE = 400
// От знака с подписью до карточки и от краёв видимой части карты, px.
const GAP = 12
const EDGE = 8

interface NodeCardsProps {
  model: Model
  // Карточки — только без подробностей и без режима островка.
  on: boolean
  // Выбранный знак: о нём говорит панель.
  chosen: string | null
}

// Карточка знака без подробностей: навели на знак или его подпись или пришли на знак с клавиатуры — через 400 мс рядом
// встаёт то, что с подробностями стоит под именем. Карточка стоит, пока указатель на знаке, его подписи или на ней
// самой; ушёл и со знака, и с карточки и за 400 мс не вернулся — гаснет. По пути на карточку соседний знак её не
// сменит: своя карточка у него встаёт, только когда указатель пробыл на нём 400 мс, а эта к тому времени погасла бы
// сама. Ещё гаснет, когда ушёл фокус, по Esc, нажатию, прокрутке и колесу (WCAG 1.4.13). Слушатели — на окне карты:
// движение карты React не трогает. Указатель — по его движению, а не по входу в элемент: после прокрутки карточку даёт
// любой сдвиг указателя.
export function NodeCards({ model, on, chosen }: NodeCardsProps) {
  const anchor = useRef<HTMLSpanElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const id = useId()
  // Знак карточки и куда она встаёт: в основную область страницы, чтобы всё содержимое было под ориентирами.
  const [card, setCard] = useState<{ node: string; host: HTMLElement } | null>(null)
  // Знак под указателем — и между перезапусками слушателей (выбор, смена карты): на нажатом знаке карточка не встаёт,
  // пока указатель с него не ушёл.
  const under = useRef<string | null>(null)
  // Указатель над карточкой: уйдёт с неё — карточка погаснет, как со знака.
  const over = useRef<(inside: boolean) => void>(() => undefined)

  useEffect(() => {
    if (!on) return
    const frame = need(anchor.current?.closest<HTMLElement>('.xpm-window'))
    const host = frame.closest<HTMLElement>('main') ?? document.body
    let showing = 0
    let leaving = 0
    let shown: string | null = null
    let by: 'pointer' | 'key' | null = null
    // Указатель на карточке. Окно карты отпускает его уже на ней: вход на карточку React зовёт на выходе указателя из
    // листа, а уход с окна приходит следом.
    let onCard = false

    const signOf = (node: string) =>
      ownerOf(frame, node)?.querySelector<HTMLElement>('.xpm-sign') ?? null
    const ok = (node: string) =>
      node !== chosen && cardWorthy(nodeOf(model, node), model.channels) && signOf(node) !== null
    // Гасит карточку; карточка знака, на который указатель уже перешёл, встаёт в свой срок.
    const fade = () => {
      clearTimeout(leaving)
      leaving = 0
      // карточка гаснет и под указателем — по Esc: ухода с неё уже не будет
      onCard = false
      if (shown) signOf(shown)?.removeAttribute('aria-describedby')
      shown = null
      by = null
      setCard(null)
    }
    // Гасит и карточку, и ту, что готовится.
    const hide = () => {
      clearTimeout(showing)
      fade()
    }
    const aim = (node: string | null, how: 'pointer' | 'key') => {
      clearTimeout(showing)
      if (node !== null && node === shown) {
        clearTimeout(leaving)
        leaving = 0
        return
      }
      if (shown !== null && leaving === 0 && !onCard) leaving = window.setTimeout(fade, LEAVE)
      if (node === null) return
      showing = window.setTimeout(() => {
        // карту тянули — следующий сдвиг указателя спросит снова
        if (frame.hasAttribute('data-panning')) {
          under.current = null
          return
        }
        if (!ok(node)) return
        hide()
        shown = node
        by = how
        signOf(node)?.setAttribute('aria-describedby', id)
        setCard({ node, host })
      }, SHOW)
    }
    over.current = (inside) => {
      onCard = inside
      if (inside) {
        clearTimeout(leaving)
        leaving = 0
      } else if (by === 'pointer') aim(null, 'pointer')
    }

    const nodeAt = (target: EventTarget | null) =>
      target instanceof Element
        ? (target.closest<HTMLElement>('[data-node]')?.dataset.node ?? null)
        : null
    const removers: (() => void)[] = []
    const listenFrame = <K extends keyof HTMLElementEventMap>(
      type: K,
      listener: (event: HTMLElementEventMap[K]) => void,
      options: AddEventListenerOptions = {},
    ) => {
      frame.addEventListener(type, listener, options)
      removers.push(() => frame.removeEventListener(type, listener, options))
    }
    const listenDocument = <K extends keyof DocumentEventMap>(
      type: K,
      listener: (event: DocumentEventMap[K]) => void,
      options: AddEventListenerOptions = {},
    ) => {
      document.addEventListener(type, listener, options)
      removers.push(() => document.removeEventListener(type, listener, options))
    }
    listenFrame('pointermove', (event) => {
      if (event.pointerType === 'touch') return
      const node = nodeAt(event.target)
      if (node === under.current) return
      under.current = node
      if (node !== null || by !== 'key') aim(node, 'pointer')
    })
    listenFrame('pointerleave', () => {
      under.current = null
      if (by !== 'key') aim(null, 'pointer')
    })
    listenFrame('focusin', (event) => {
      const target = event.target
      if (target instanceof Element && target.matches('.xpm-sign:focus-visible')) {
        aim(nodeAt(target), 'key')
      }
    })
    listenFrame('focusout', () => {
      if (by === 'key') hide()
      else if (under.current === null) clearTimeout(showing)
    })
    // Карта поехала под карточкой или её крутят колесом: карточка стоит не у своего знака. Под указателем теперь другое
    // место карты — следующий сдвиг указателя спросит снова.
    const away = () => {
      under.current = null
      hide()
    }
    listenFrame('scroll', away, { capture: true, passive: true })
    listenFrame('wheel', away, { capture: true, passive: true })
    listenDocument(
      'pointerdown',
      (event) => {
        if (!(event.target instanceof Node) || !sheet.current?.contains(event.target)) hide()
      },
      { capture: true },
    )
    // Esc гасит карточку раньше, чем снимает выбор.
    listenDocument(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || shown === null) return
        event.preventDefault()
        event.stopPropagation()
        hide()
      },
      { capture: true },
    )
    return () => {
      for (const remove of removers) remove()
      hide()
    }
  }, [on, chosen, model, id])

  // Место: справа от знака с подписью, слева, под ним, над ним — где карточка помещается в видимой части карты;
  // нигде целиком — там, где выше место, со своей прокруткой.
  useLayoutEffect(() => {
    const node = sheet.current
    if (card === null || !node) return
    const frame = need(anchor.current?.closest<HTMLElement>('.xpm-window'))
    const owner = need(ownerOf(frame, card.node))
    const box = owner.getBoundingClientRect()
    const view = frame.getBoundingClientRect()
    const cover = Number(frame.dataset.tipRoomRight ?? 0)
    const area = {
      left: view.left + EDGE,
      right: view.right - cover - EDGE,
      top: view.top + EDGE,
      bottom: view.bottom - EDGE,
    }
    const { x, y, height } = cardPlace(
      box,
      { width: node.offsetWidth, height: node.offsetHeight },
      area,
    )
    node.style.maxHeight = height === null ? '' : `${height}px`
    node.style.translate = `${x}px ${y}px`
  }, [card])

  return (
    <>
      <span ref={anchor} hidden />
      {on &&
        card !== null &&
        createPortal(
          <div
            ref={sheet}
            id={id}
            role="tooltip"
            className="xpm-card"
            // в карточке подсказок нет: она сама и есть пояснение
            data-tip-mute=""
            onPointerEnter={() => over.current(true)}
            onPointerLeave={() => over.current(false)}
          >
            <NodeCardBody node={nodeOf(model, card.node)} model={model} />
          </div>,
          card.host,
        )}
    </>
  )
}

// Знак с подписью на листе; id узла — не селектор CSS, поэтому сравнением, а не запросом по значению.
const ownerOf = (frame: HTMLElement, node: string) =>
  [...frame.querySelectorAll<HTMLElement>('.xpm-stage [data-node]')].find(
    (owner) => owner.dataset.node === node,
  )

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

// Где встать карточке размера size у знака с подписью box в видимой части area: справа, слева, под, над — первое
// место, где она целиком; нигде — под или над, где выше, с высотой height (прокрутка внутри).
export function cardPlace(
  box: Box,
  size: { width: number; height: number },
  area: Box,
): { x: number; y: number; height: number | null } {
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
  const { width, height } = size
  const y = clamp(box.top, area.top, area.bottom - height)
  const x = clamp(box.left, area.left, area.right - width)
  const spots = [
    { x: box.right + GAP, y },
    { x: box.left - GAP - width, y },
    { x, y: box.bottom + GAP },
    { x, y: box.top - GAP - height },
  ]
  const fits = spots.find(
    (spot) =>
      spot.x >= area.left &&
      spot.x + width <= area.right &&
      spot.y >= area.top &&
      spot.y + height <= area.bottom,
  )
  if (fits) return { ...fits, height: null }
  const under = area.bottom - box.bottom - GAP
  const above = box.top - GAP - area.top
  return under >= above
    ? { x, y: box.bottom + GAP, height: under }
    : { x, y: box.top - GAP - Math.min(height, above), height: above }
}
