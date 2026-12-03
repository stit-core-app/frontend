import { createContext, type ReactNode, useContext, useState } from 'react'

interface Slot {
  node: HTMLElement | null
  setNode: (node: HTMLElement | null) => void
}

const SlotContext = createContext<Slot | null>(null)
// Ширина под панелью — своими контекстами и ниже слота: она меняется, пока панель тянут за ручку, а слоту и самой
// панели это не нужно — перерисовываются только те, кто встаёт левее панели.
const CoverContext = createContext(0)
const CoverReportContext = createContext<((width: number) => void) | null>(null)

// Слот панели справа. Провайдер и место держит оболочка, панель рисует экран, который её открыл: в разметке она
// встаёт рядом с main, а не внутри — дополнительная область страницы не вкладывается в основную.
export function SidePanelProvider({ children }: { children: ReactNode }) {
  const [node, setNode] = useState<HTMLElement | null>(null)
  return (
    <SlotContext value={{ node, setNode }}>
      <CoverScope>{children}</CoverScope>
    </SlotContext>
  )
}

// Детей обёртка получает готовыми: новая ширина перерисовывает её саму и тех, кто ширину читает, а не всё дерево.
function CoverScope({ children }: { children: ReactNode }) {
  const [cover, setCover] = useState(0)
  return (
    <CoverReportContext value={setCover}>
      <CoverContext value={cover}>{children}</CoverContext>
    </CoverReportContext>
  )
}

export function SidePanelSlot() {
  return <div ref={useContext(SlotContext)?.setNode} />
}

export function useSidePanelNode(): HTMLElement | null {
  return useContext(SlotContext)?.node ?? null
}

// Сколько пикселей справа закрывает открытая панель: лист под ней не сжимается, видна его часть левее.
export function useSidePanelCover(): number {
  return useContext(CoverContext)
}

export function useSidePanelCoverReport(): ((width: number) => void) | null {
  return useContext(CoverReportContext)
}
