// Работа в простое браузера; где requestIdleCallback нет (Safari), — после текущей задачи. Возвращает отмену.
export function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(work)
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(work, 0)
  return () => window.clearTimeout(id)
}
