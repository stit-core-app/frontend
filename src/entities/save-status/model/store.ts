import { create } from 'zustand'

export type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'written'; at: Date }
  | { kind: 'failed' }

interface SaveStatusState {
  status: SaveStatus
  setStatus: (status: SaveStatus) => void
}

// Запись правок открытой карты: правку пишут холст и панель элемента, а показывает шапка — справа, в слоте
// постоянной ширины. Состояние живёт до перезагрузки: время записи после неё приходит с сервера.
export const useSaveStatus = create<SaveStatusState>()((set) => ({
  status: { kind: 'idle' },
  setStatus: (status) => set({ status }),
}))

export function writtenTime(at: Date): string {
  return at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}
