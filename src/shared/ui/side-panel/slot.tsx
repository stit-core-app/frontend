import { createContext, type ReactNode, useContext, useState } from 'react'

// Что сейчас справа: сколько пикселей закрывает открытая панель и встала ли она без движения.
export interface SidePanelShow {
  cover: number
  // Без движения: экран открылся сразу с панелью или одна панель сменила другую.
  still: boolean
}

interface Slot {
  node: HTMLElement | null
  setNode: (node: HTMLElement | null) => void
}

interface CoverReport {
  report: (cover: number, still?: boolean) => void
  // Что панель сообщила последним — сразу, без перерисовки: уходящая панель так узнаёт, что её сменила другая.
  latest: () => number
}

const NONE: SidePanelShow = { cover: 0, still: false }

const SlotContext = createContext<Slot | null>(null)
// Ширина под панелью — своими контекстами и ниже слота: она меняется, пока панель тянут за ручку, а слоту и самой
// панели это не нужно — перерисовываются только те, кто встаёт левее панели.
const CoverContext = createContext<SidePanelShow>(NONE)
const CoverReportContext = createContext<CoverReport | null>(null)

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
  const [show, setShow] = useState<SidePanelShow>(NONE)
  // Одни и те же функции на всё время: панель держит их в зависимостях эффекта замера.
  const [reports] = useState<CoverReport>(() => {
    let last = 0
    return {
      report: (cover, still = false) => {
        last = cover
        setShow((now) => (now.cover === cover && now.still === still ? now : { cover, still }))
      },
      latest: () => last,
    }
  })
  return (
    <CoverReportContext value={reports}>
      <CoverContext value={show}>{children}</CoverContext>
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
  return useContext(CoverContext).cover
}

// Ширина открытой панели и как она встала: окно карты ужимается сразу или после её движения.
export function useSidePanelShow(): SidePanelShow {
  return useContext(CoverContext)
}

export function useSidePanelCoverReport(): CoverReport['report'] | null {
  return useContext(CoverReportContext)?.report ?? null
}

export function useSidePanelLatest(): CoverReport['latest'] | null {
  return useContext(CoverReportContext)?.latest ?? null
}
