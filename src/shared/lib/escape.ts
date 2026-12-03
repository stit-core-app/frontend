import { useEffect, useEffectEvent } from 'react'

// Шаги Esc по порядку: открытое раньше в этом списке закрывается первым (legend-key-esc). Окно — сразу за меню: всё,
// что под ним, ждёт, пока его не закроют. «Только карта» — последним: сначала Esc закрывает всё на карте.
export const ESCAPE_STEPS = [
  'menu',
  'modal',
  'card',
  'mode',
  'field',
  'row',
  'list',
  'panel',
  'selection',
  'screen',
] as const

export type EscapeStep = (typeof ESCAPE_STEPS)[number]

interface Closer {
  step: EscapeStep
  close: () => void
  // Где был фокус, когда шаг открылся: туда он вернётся, если закрытие оставит его ни на чём.
  opener: Element | null
}

// Открытые шаги в порядке открытия.
const opened: Closer[] = []

const rank = (step: EscapeStep) => ESCAPE_STEPS.indexOf(step)

// Ближайший шаг: самый ранний по порядку, из равных — открытый последним.
function nearest(): Closer | undefined {
  let next: Closer | undefined
  for (const closer of opened) {
    if (!next || rank(closer.step) <= rank(next.step)) next = closer
  }
  return next
}

// Открыт ли шаг раньше данного: тогда Esc закроет его, а не данный.
export function escapesBefore(step: EscapeStep): boolean {
  const next = nearest()
  return next !== undefined && rank(next.step) < rank(step)
}

// Открыт ли хоть один шаг: Esc тогда идёт ему, а не тому, кто ловит его сам.
export const escapeOpen = () => opened.length > 0

const lost = (element: Element | null) =>
  element === null ||
  element === document.body ||
  !element.isConnected ||
  element.closest('[hidden]') !== null

// Esc, который не забрал элемент в фокусе — меню, поле, — закрывает ближайший шаг. Фокус, оставшийся ни на чём,
// возвращается туда, где был, когда шаг открылся; ответ React на закрытие приходит раньше этой проверки.
function onKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
  const next = nearest()
  if (!next) return
  event.preventDefault()
  next.close()
  queueMicrotask(() => {
    const { opener } = next
    if (opener instanceof HTMLElement && !lost(opener) && lost(document.activeElement)) {
      opener.focus()
    }
  })
}

// Шаг открыт, пока не вызвана возвращённая функция. Для кода вне React; в компоненте — useEscape.
export function addEscape(step: EscapeStep, close: () => void): () => void {
  const closer: Closer = { step, close, opener: document.activeElement }
  opened.push(closer)
  if (opened.length === 1) document.addEventListener('keydown', onKeyDown)
  return () => {
    const at = opened.indexOf(closer)
    if (at >= 0) opened.splice(at, 1)
    if (opened.length === 0) document.removeEventListener('keydown', onKeyDown)
  }
}

// Пока active, шаг step открыт: Esc зовёт close — свежий с каждой отрисовки.
export function useEscape(step: EscapeStep, close: () => void, active = true) {
  const run = useEffectEvent(close)
  useEffect(() => {
    if (!active) return
    return addEscape(step, () => run())
  }, [step, active])
}
