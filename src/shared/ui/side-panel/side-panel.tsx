import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/shared/lib'
import { useSidePanelCoverReport, useSidePanelNode } from './slot'
import { panelWidth, usePanelWidth, widthByKey } from './width'

interface SidePanelProps {
  // id тела панели: на него указывает кнопка, которая её открыла.
  id?: string | undefined
  label: string
  // Что открыто в панели: его называет кнопка «Показать панель», когда панель спрятана.
  title: string
  // Шапка панели; без неё — заголовок title.
  head?: ReactNode
  // Имя прокручиваемой части для чтеца.
  bodyLabel?: string
  // Тело берёт фокус: внутри нечему его взять, а прокрутить с клавиатуры его надо.
  bodyFocus?: boolean
  // Ручка ширины у левого края: имя и подсказка. Без неё ширина обычная.
  resize?: { label: string; tip: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  // Esc внутри панели. Без него Esc панель не трогает.
  onEscape?: (() => void) | undefined
  children: ReactNode
}

// Панель справа ложится на край листа от шапки до низа окна, лист под ней не перестраивается. «Скрыть» прячет
// содержимое, но не размонтирует: та же кнопка на том же месте возвращает его с прокруткой и набранным.
export function SidePanel({
  id,
  label,
  title,
  head,
  bodyLabel,
  bodyFocus,
  resize,
  open,
  onOpenChange,
  onEscape,
  children,
}: SidePanelProps) {
  const slot = useSidePanelNode()
  const report = useSidePanelCoverReport()
  const aside = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; width: number } | null>(null)
  const saved = usePanelWidth((state) => state.width)
  const setWidth = usePanelWidth((state) => state.setWidth)
  const width = resize ? saved : panelWidth.base
  const generated = useId()
  const bodyId = id ?? generated
  const leave = useEffectEvent(() => onEscape?.())
  const escapes = onEscape !== undefined

  // Открытая панель говорит оболочке свою ширину: «Вся карта» и островок встают левее неё.
  useLayoutEffect(() => {
    const shown = body.current
    // Тела нет, пока нет слота: появился слот — панель меряется заново.
    if (!open || !slot || !shown || !report) return
    const measure = () => report(shown.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(shown)
    return () => {
      observer.disconnect()
      report(0)
    }
  }, [open, report, slot])

  // Esc внутри панели решает тот, кто её открыл: что закрыть и куда вернуть фокус.
  useEffect(() => {
    const node = aside.current
    if (!escapes || !slot || !node) return
    const off = new AbortController()
    node.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        leave()
      },
      { signal: off.signal },
    )
    return () => off.abort()
  }, [escapes, slot])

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
    <aside ref={aside} aria-label={label}>
      <div
        ref={body}
        id={bodyId}
        hidden={!open}
        style={{ width }}
        className="@container absolute inset-y-0 right-0 z-10 flex flex-col max-w-full border-l border-subtle bg-surface [transition:translate_var(--motion-transition-panelEnter)] starting:translate-x-full motion-reduce:transition-none"
      >
        {resize && (
          <hr
            aria-orientation="vertical"
            aria-label={resize.label}
            aria-valuemin={panelWidth.min}
            aria-valuemax={panelWidth.max}
            aria-valuenow={width}
            title={resize.tip}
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
          className="flex-1 min-h-0 pb-6 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
        >
          {children}
        </section>
      </div>
      <button
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className={cn(
          'absolute top-4 right-6 z-20 flex items-center justify-center size-control rounded-control text-primary cursor-pointer hover:bg-control-hover active:bg-control-active',
          open ? 'bg-surface' : 'bg-raised border border-strong shadow-overlay',
        )}
      >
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
      </button>
    </aside>,
    slot,
  )
}
