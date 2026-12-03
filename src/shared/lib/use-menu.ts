import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from 'react'

const STEPS: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
}

// Раскрытие у кнопки: меню или список ссылок. Строки — элементы с `data-row` в коробке boxRef, вместе с кнопкой.
// Открытое ставит фокус на отмеченную строку (`data-row="now"`), без неё — на первую; стрелки, Home и End ходят по
// кругу. Esc закрывает и возвращает фокус на кнопку; Tab, нажатие мимо и уход фокуса просто закрывают. opened —
// раскрыто сразу: меню открыли не кнопкой, а правой кнопкой мыши или клавишами.
export function useMenu(opened = false) {
  const [open, setOpen] = useState(opened)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const box = boxRef.current
    if (!open || !box) return

    const rows = () => [...box.querySelectorAll<HTMLElement>('[data-row]')]
    const first = rows()
    const marked = first.find((row) => row.dataset.row === 'now')
    const start = marked ?? first[0]
    start?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        buttonRef.current?.focus()
        return
      }
      if (event.key === 'Tab') {
        setOpen(false)
        return
      }
      const step = STEPS[event.key]
      if (!step) return
      event.preventDefault()
      const all = rows()
      const at = all.findIndex((row) => row.contains(document.activeElement))
      all[step(at, all.length)]?.focus()
    }
    const closeOutside = (target: EventTarget | null) => {
      if (target instanceof Node && !box.contains(target)) setOpen(false)
    }
    const onFocusOut = (event: FocusEvent) => closeOutside(event.relatedTarget)
    const onPointerDown = (event: PointerEvent) => closeOutside(event.target)

    box.addEventListener('keydown', onKeyDown)
    box.addEventListener('focusout', onFocusOut)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      box.removeEventListener('keydown', onKeyDown)
      box.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  return {
    open,
    boxRef,
    buttonRef,
    toggle: () => setOpen((was) => !was),
    close: () => {
      setOpen(false)
      buttonRef.current?.focus()
    },
    // После перехода по ссылке: фокус остаётся у страницы, а не возвращается на кнопку.
    dismiss: () => setOpen(false),
    openOnArrow: (event: ReactKeyboardEvent) => {
      if (open || event.key !== 'ArrowDown') return
      event.preventDefault()
      setOpen(true)
    },
  }
}
