import { create } from 'zustand'

// Линия, которую подсвечивает строка панели под указателем или в фокусе: холст рисует её, как наведение.
const useLitLine = create<{ line: string | null }>()(() => ({ line: null }))

export const lightLine = (line: string | null) => useLitLine.setState({ line })

export const useLitLineId = () => useLitLine((state) => state.line)
