import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn, useEscape } from '@/shared/lib'

const FIELDS = ['input', 'select', 'textarea']
const FOCUSABLE = ['a[href]', 'button', '[tabindex]', ...FIELDS].join(', ')

const usable = (node: HTMLElement) =>
  !node.matches(':disabled') &&
  node.getAttribute('tabindex') !== '-1' &&
  !(node instanceof HTMLInputElement && node.type === 'hidden') &&
  node.closest('[hidden], [inert]') === null

const focusables = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable)

interface ModalProps {
  open: boolean
  // Заголовок окна — его имя для чтеца.
  title: string
  // «form» — окно задачи с полями, «confirm» — подтверждение.
  width?: 'form' | 'confirm'
  // Esc и «Отмена»: окно закрывает тот, кто его открыл.
  onClose: () => void
  // Тело читается при открытии вслед за заголовком: текст подтверждения.
  describe?: boolean
  // Кнопки: главное действие — последней, справа.
  footer: ReactNode
  children: ReactNode
}

// Окно — короткая задача, которую человек начал сам. Фокус — в первое поле, а без полей — на первую кнопку; Tab из
// окна не выходит, лист под ним недоступен; Esc закрывает, и фокус возвращается туда, откуда окно открыли.
export function Modal({
  open,
  title,
  width = 'form',
  onClose,
  describe = false,
  footer,
  children,
}: ModalProps) {
  const layer = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  // Закрытое окно уходит движением: лист живёт, пока не погаснет.
  const [leaving, setLeaving] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  const [scrolls, setScrolls] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    setLeaving(!open)
  }

  useEscape('modal', onClose, open)

  useLayoutEffect(() => {
    const own = layer.current
    const node = sheet.current
    if (!open || !own || !node) return
    const opener = document.activeElement
    const others = [...document.body.children].filter(
      (child) => child !== own && !child.hasAttribute('inert'),
    )
    for (const child of others) child.setAttribute('inert', '')
    // Кнопку, которой положено взять фокус, называет data-autofocus; без неё — первое поле, без полей — первая кнопка.
    const all = focusables(node)
    const first =
      all.find((one) => one.hasAttribute('data-autofocus')) ??
      all.find((one) => one.matches(FIELDS.join(', '))) ??
      all[0]
    first?.focus()

    const off = new AbortController()
    node.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Tab') return
        const all = focusables(node)
        const [head] = all
        const tail = all.at(-1)
        if (!head || !tail) return
        if (event.shiftKey && document.activeElement === head) {
          event.preventDefault()
          tail.focus()
        } else if (!event.shiftKey && document.activeElement === tail) {
          event.preventDefault()
          head.focus()
        }
      },
      { signal: off.signal },
    )
    return () => {
      off.abort()
      for (const child of others) child.removeAttribute('inert')
      // После коммита: в нём React вернул бы фокус в уходящее окно — оно ещё на месте, пока гаснет.
      queueMicrotask(() => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
      })
    }
  }, [open])

  // Граница над кнопками — только когда тело прокручивается.
  useLayoutEffect(() => {
    const node = body.current
    if (!node) return
    const measure = () => setScrolls(node.scrollHeight > node.clientHeight)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  })

  useEffect(() => {
    const node = layer.current
    if (!leaving || !node) return
    if (!(Number.parseFloat(getComputedStyle(node).transitionDuration) > 0)) {
      setLeaving(false)
      return
    }
    const done = (event: TransitionEvent) => {
      if (event.target === node) setLeaving(false)
    }
    node.addEventListener('transitionend', done)
    return () => node.removeEventListener('transitionend', done)
  }, [leaving])

  if (!open && !leaving) return null
  return createPortal(
    <div
      ref={layer}
      // Уходящее окно уже ничего не принимает и чтецу не видно.
      inert={open ? undefined : true}
      className={cn(
        'fixed inset-0 z-modal flex items-center justify-center p-4 bg-scrim',
        open
          ? 'starting:opacity-0 [transition:opacity_var(--motion-transition-modalEnter)]'
          : 'opacity-0 pointer-events-none [transition:opacity_var(--motion-transition-modalExit)]',
      )}
    >
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describe ? bodyId : undefined}
        className={cn(
          'flex flex-col max-w-full max-h-full p-6 rounded-sheet border border-subtle bg-raised shadow-modal text-body text-primary',
          width === 'confirm' ? 'w-modal-confirm' : 'w-modal-form',
        )}
      >
        <h2 id={titleId} className="flex-none m-0 text-title">
          {title}
        </h2>
        <div
          ref={body}
          id={bodyId}
          className="min-h-0 mt-4 overflow-x-hidden overflow-y-auto overscroll-contain"
        >
          {children}
        </div>
        <div
          className={cn(
            'flex-none flex flex-wrap justify-end gap-2 mt-6',
            scrolls && 'pt-4 border-t border-subtle',
          )}
        >
          {footer}
        </div>
      </section>
    </div>,
    document.body,
  )
}
