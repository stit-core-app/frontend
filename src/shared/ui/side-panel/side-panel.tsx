import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { cn, motionOf, useEscape } from '@/shared/lib'
import {
  useSidePanelCover,
  useSidePanelCoverReport,
  useSidePanelLatest,
  useSidePanelNode,
  useSidePanelTabReport,
} from './slot'
import { panelWidth, usePanelWidth, widthByKey } from './width'

interface SidePanelProps {
  // id тела панели: на него указывает кнопка, которая её открыла.
  id?: string | undefined
  label: string
  // Что открыто в панели: его называет кнопка «Показать панель», когда панель спрятана.
  title: string
  // Шапка панели; без неё — заголовок title.
  head?: ReactNode
  // Знак выбранного элемента, дорожки или вида на язычке спрятанной панели; без него — значок панели.
  tabIcon?: ReactNode
  // Имя прокручиваемой части для чтеца.
  bodyLabel?: string
  // Тело берёт фокус: внутри нечему его взять, а прокрутить с клавиатуры его надо.
  bodyFocus?: boolean
  // Ручка ширины у левого края: имя и подсказка. Без неё ширина обычная.
  resize?: { label: string; tip: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  // Esc на шаге «панель»: что закрыть и куда вернуть фокус, решает тот, кто панель открыл. Без него Esc её не трогает.
  onEscape?: (() => void) | undefined
  children: ReactNode
}

// Панель справа ложится на край листа от шапки до низа окна. Выезжает от правого края и уходит за него; первый
// показ экрана с панелью и смена одной панели другой — без движения. «Скрыть» прячет содержимое, но не размонтирует:
// та же кнопка возвращает его с прокруткой и набранным. Спрятанная панель — язычок: кнопка на той же высоте
// держится за правый край вплотную, скруглена слева и без тени — не висит над картой.
export function SidePanel({
  id,
  label,
  title,
  head,
  tabIcon,
  bodyLabel,
  bodyFocus,
  resize,
  open,
  onOpenChange,
  onEscape,
  children,
}: SidePanelProps) {
  const slot = useSidePanelNode()
  const cover = useSidePanelCover()
  const report = useSidePanelCoverReport()
  const latest = useSidePanelLatest()
  const reportTab = useSidePanelTabReport()
  // Слота ещё нет — экран открылся сразу с панелью; справа уже открыта другая — эта встаёт на её место.
  const [still, setStill] = useState(() => open && (slot === null || cover > 0))
  // Спрятали — следующий показ выезжает.
  if (still && !open) setStill(false)
  const body = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  // Прокрутка тела: у спрятанного её уже нет, а уходящая копия показывает то, что было на экране.
  const scrolled = useRef(0)
  const drag = useRef<{ x: number; width: number } | null>(null)
  const saved = usePanelWidth((state) => state.width)
  const setWidth = usePanelWidth((state) => state.setWidth)
  const width = resize ? saved : panelWidth.base
  const generated = useId()
  const bodyId = id ?? generated

  // Открытая панель говорит оболочке свою ширину: «Вся карта» и островок встают левее неё, окно карты ужимается.
  useLayoutEffect(() => {
    const shown = body.current
    // Тела нет, пока нет слота: появился слот — панель меряется заново.
    if (!open || !slot || !shown || !report) return
    const measure = () => report(shown.getBoundingClientRect().width, still)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(shown)
    return () => {
      observer.disconnect()
      report(0)
      leave(shown, slot, scrolled.current, latest)
    }
  }, [open, report, slot, still, latest])

  // Спрятанная панель говорит оболочке ширину язычка: плашки у правого края встают левее него.
  useLayoutEffect(() => {
    const tab = toggle.current
    if (open || !slot || !tab || !reportTab) return
    reportTab(tab.offsetWidth)
    return () => reportTab(0)
  }, [open, reportTab, slot])

  useEscape('panel', () => onEscape?.(), open && onEscape !== undefined && slot !== null)

  if (!slot) return null

  const grab = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, width }
  }
  const pull = (event: PointerEvent<HTMLElement>) => {
    const from = drag.current
    if (from) setWidth(from.width + from.x - event.clientX)
  }
  const drop = () => {
    drag.current = null
  }
  const key = (event: KeyboardEvent<HTMLElement>) => {
    const next = widthByKey(event.key, width)
    if (next === null) return
    event.preventDefault()
    setWidth(next)
  }

  const toggleLabel = open ? 'Скрыть панель' : `Показать панель: ${title}`
  return createPortal(
    <aside aria-label={label}>
      <div
        ref={body}
        id={bodyId}
        hidden={!open}
        style={{ width }}
        className={cn(
          '@container absolute inset-y-0 right-0 z-10 flex flex-col max-w-full border-l border-subtle bg-surface [transition:translate_var(--motion-transition-panelEnter)]',
          !still && 'starting:translate-x-full',
        )}
      >
        {resize && (
          <hr
            aria-orientation="vertical"
            aria-label={resize.label}
            aria-valuemin={panelWidth.min}
            aria-valuemax={panelWidth.max}
            aria-valuenow={width}
            data-tip={resize.tip}
            tabIndex={0}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={drop}
            onPointerCancel={drop}
            onDoubleClick={() => setWidth(panelWidth.base)}
            onKeyDown={key}
            className="absolute inset-y-0 -left-1 z-10 w-2 h-auto m-0 border-0 bg-transparent cursor-col-resize after:absolute after:inset-y-0 after:left-[calc(50%-1px)] after:w-0.5 after:content-[''] hover:after:bg-emphasis focus-visible:outline-none focus-visible:after:bg-emphasis"
          />
        )}
        {head ?? (
          <h2 className="flex-none m-0 pl-6 pr-16 pt-5 pb-3 text-section font-semibold">{title}</h2>
        )}
        <section
          aria-label={bodyLabel}
          tabIndex={bodyFocus ? 0 : undefined}
          onScroll={({ currentTarget }) => {
            scrolled.current = currentTarget.scrollTop
          }}
          className="flex-1 min-h-0 pb-6 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
        >
          {children}
        </section>
      </div>
      <button
        ref={toggle}
        type="button"
        aria-label={toggleLabel}
        data-tip={toggleLabel}
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className={cn(
          'absolute top-4 z-20 flex items-center justify-center size-control text-primary cursor-pointer hover:bg-control-hover active:bg-control-active',
          open
            ? 'right-6 rounded-control bg-surface'
            : 'right-0 rounded-l-control bg-raised border border-r-0 border-strong',
        )}
      >
        {!open && tabIcon ? (
          tabIcon
        ) : (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM15 4v16" />
            <path d={open ? 'M9 10l2 2l-2 2' : 'M10 10l-2 2l2 2'} />
          </svg>
        )}
      </button>
    </aside>,
    slot,
  )
}

// Ушедшая панель доезжает до края копией: нажать на неё нельзя, чтец её не видит. Её место заняла другая панель
// или движение выключено — копии нет.
function leave(
  body: HTMLElement,
  slot: HTMLElement,
  scroll: number,
  latest: (() => number) | null,
) {
  const { duration, easing } = motionOf(document.documentElement, '--motion-transition-panelExit')
  if (duration <= 0) return
  const ghost = body.cloneNode(true)
  if (!(ghost instanceof HTMLElement)) return
  queueMicrotask(() => {
    if ((latest?.() ?? 0) > 0) return
    for (const node of [ghost, ...ghost.querySelectorAll('[id]')]) node.removeAttribute('id')
    ghost.hidden = false
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    ghost.style.transition = 'none'
    ghost.style.pointerEvents = 'none'
    slot.append(ghost)
    const part = ghost.querySelector('section')
    if (part) part.scrollTop = scroll
    const done = () => ghost.remove()
    const move = ghost.animate({ translate: ['0 0', '100% 0'] }, { duration, easing })
    move.onfinish = done
    move.oncancel = done
  })
}
