// Длительность и кривая из токена движения ДС, «200ms cubic-bezier(…)»; при «Уменьшить движение» токен — 0 мс.
// Нет токена — 0: движения нет.
export function motionOf(node: Element, token: string): { duration: number; easing: string } {
  const value = getComputedStyle(node).getPropertyValue(token).trim()
  const [time = '', ...curve] = value.split(/\s+/)
  const duration = Number.parseFloat(time) * (time.endsWith('ms') ? 1 : 1000)
  return { duration: Number.isFinite(duration) ? duration : 0, easing: curve.join(' ') || 'linear' }
}
