import { useRouterState } from '@tanstack/react-router'
import { type RefObject, useEffect, useRef } from 'react'

interface Seen {
  heading: HTMLElement | null
  text: string
}

// Заголовок заготовки, пока экран ждёт данных, помечен data-placeholder: его сменит заголовок экрана.
const placeholder = (heading: HTMLElement | null) =>
  heading === null || heading.hasAttribute('data-placeholder')

// Другой экран — фокус на его заголовке h1: чтец называет экран, а Tab идёт от его начала. Экран другой, если
// другой заголовок: выбор знака на той же карте его не меняет, и фокус остаётся на знаке. Первый экран после загрузки
// фокус не берёт, а переход меряется по готовому экрану — не по экрану ожидания.
export function useScreenFocus(main: RefObject<HTMLElement | null>) {
  const shown = useRouterState({
    select: (state) => (state.status === 'idle' ? state.resolvedLocation?.href : undefined),
  })
  const last = useRef<Seen | null>(null)

  useEffect(() => {
    const root = main.current
    if (shown === undefined || root === null) return
    const remember = (heading: HTMLElement | null) => {
      last.current = { heading, text: heading?.textContent ?? '' }
    }
    const take = (heading: HTMLElement) => {
      // Атрибутом: свойство tabIndex = −1 в happy-dom снимает атрибут.
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
      heading.focus({ preventScroll: true })
    }
    const heading = root.querySelector('h1')
    const before = last.current
    remember(heading)
    const moved =
      before !== null &&
      heading !== null &&
      (before.heading !== heading || before.text !== heading.textContent)
    if (moved) take(heading)
    // Заголовок экрана уже на месте — следить не за чем: наблюдатель всего листа дорог, на холсте он срабатывал бы на
    // каждый контур линии под указателем.
    if (!placeholder(heading)) return

    // Экран дорисовывается: пришли данные, и заголовок заготовки сменился заголовком экрана. Новый запоминается — выбор
    // на том же экране не считается сменой; фокус, который ушёл вместе с заголовком заготовки, переходит на новый.
    // Пришёл заголовок экрана — наблюдатель больше не нужен.
    const observer = new MutationObserver(() => {
      const next = root.querySelector('h1')
      if (next === null || next === last.current?.heading) return
      const lost = document.activeElement === null || document.activeElement === document.body
      remember(next)
      if (moved && lost) take(next)
      if (!placeholder(next)) observer.disconnect()
    })
    observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [shown, main])
}
