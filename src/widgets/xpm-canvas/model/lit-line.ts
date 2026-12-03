import { createStore } from 'zustand/vanilla'

// Линия, которую подсвечивает строка панели под указателем или в фокусе: холст рисует её, как наведение.
const litLine = createStore<{ line: string | null }>()(() => ({ line: null }))

export const lightLine = (line: string | null) => litLine.setState({ line })

// Подсветка — вне React: лист карты держит её в своём хранилище наведения и на неё не перерисовывается.
export function watchLitLine(listener: (line: string | null) => void) {
  listener(litLine.getState().line)
  return litLine.subscribe(({ line }) => listener(line))
}
