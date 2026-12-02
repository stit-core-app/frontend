import { createContext, type ReactNode, useContext, useState } from 'react'

interface Slot {
  node: HTMLElement | null
  setNode: (node: HTMLElement | null) => void
  cover: number
  setCover: (width: number) => void
}

const SlotContext = createContext<Slot | null>(null)

// Слот панели справа. Провайдер и место держит оболочка, панель рисует экран, который её открыл: в разметке она
// встаёт рядом с main, а не внутри — дополнительная область страницы не вкладывается в основную.
export function SidePanelProvider({ children }: { children: ReactNode }) {
  const [node, setNode] = useState<HTMLElement | null>(null)
  const [cover, setCover] = useState(0)
  return <SlotContext value={{ node, setNode, cover, setCover }}>{children}</SlotContext>
}

export function SidePanelSlot() {
  return <div ref={useContext(SlotContext)?.setNode} />
}

export function useSidePanelNode(): HTMLElement | null {
  return useContext(SlotContext)?.node ?? null
}

// Сколько пикселей справа закрывает открытая панель: лист под ней не сжимается, видна его часть левее.
export function useSidePanelCover(): number {
  return useContext(SlotContext)?.cover ?? 0
}

export function useSidePanelCoverReport(): ((width: number) => void) | null {
  return useContext(SlotContext)?.setCover ?? null
}
