import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const MIN = 320
const BASE = 360
const MAX = 560
const STEP = 20

export const panelWidth = {
  min: MIN,
  base: BASE,
  max: MAX,
  clamp: (width: number) => Math.min(MAX, Math.max(MIN, Math.round(width))),
}

interface WidthState {
  width: number
  setWidth: (width: number) => void
}

// Ширину панели справа помнит браузер: одна на все экраны с панелью и переживает перезагрузку.
export const usePanelWidth = create<WidthState>()(
  persist(
    (set) => ({
      width: BASE,
      setWidth: (width) => set({ width: panelWidth.clamp(width) }),
    }),
    { name: 'app.side-width.v1' },
  ),
)

// Ручка у левого края: стрелка влево расширяет панель, вправо сужает; Home и End — пределы, Enter — обычная.
export function widthByKey(key: string, width: number): number | null {
  if (key === 'ArrowLeft') return panelWidth.clamp(width + STEP)
  if (key === 'ArrowRight') return panelWidth.clamp(width - STEP)
  if (key === 'Home') return MIN
  if (key === 'End') return MAX
  if (key === 'Enter') return BASE
  return null
}
