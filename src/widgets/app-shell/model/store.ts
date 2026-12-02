import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface MapRef {
  project: string
  map: string
}

interface ShellState {
  navWide: boolean
  lastMap: MapRef | null
  toggleNav: () => void
  rememberMap: (map: MapRef) => void
}

// Раскрыта ли левая панель и какая карта открыта последней: одно на все экраны и переживает перезагрузку.
// По умолчанию панель свёрнута в полоску иконок.
export const useShellStore = create<ShellState>()(
  persist(
    (set) => ({
      navWide: false,
      lastMap: null,
      toggleNav: () => set((state) => ({ navWide: !state.navWide })),
      rememberMap: (lastMap) => set({ lastMap }),
    }),
    { name: 'app.shell.v1' },
  ),
)

// Последняя открытая карта — куда вести после входа без адреса возврата; браузер её не помнит — null.
export const lastMap = (): MapRef | null => useShellStore.getState().lastMap
