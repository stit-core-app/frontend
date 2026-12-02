import { create } from 'zustand'

// «Отменить» в уведомлении: подпись — строкой реестра того, кто его показал.
export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastItem {
  id: number
  text: string
  action?: ToastAction | undefined
  // Закрыто и уходит: строка живёт, пока не кончится движение ухода.
  leaving: boolean
}

interface ToastState {
  items: ToastItem[]
  // Высота того, что стоит у низа листа: островок карты со строкой режима. Уведомления встают над ним.
  floor: number
  show: (text: string, action?: ToastAction) => number
  close: (id: number) => void
  drop: (id: number) => void
}

// На экране — не больше двух уведомлений, новое ниже: третье вытесняет самое старое.
const LIMIT = 2

let last = 0

export const useToasts = create<ToastState>()((set) => ({
  items: [],
  floor: 0,
  show: (text, action) => {
    last += 1
    const item: ToastItem = { id: last, text, action, leaving: false }
    set((state) => ({ items: [...state.items.filter((old) => !old.leaving), item].slice(-LIMIT) }))
    return item.id
  },
  close: (id) =>
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, leaving: true } : item)),
    })),
  drop: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
}))

// Показать уведомление: без действия оно гаснет само через 6 с, с «Отменить» живёт, пока его не закроют или не
// отменят. Возвращает id — им уведомление закрывают.
export const showToast = (text: string, action?: ToastAction) =>
  useToasts.getState().show(text, action)

export const closeToast = (id: number) => useToasts.getState().close(id)

// Островок карты говорит свою высоту, пока стоит у низа листа; ушёл — 0.
export const liftToasts = (floor: number) => useToasts.setState({ floor })

export const useToastFloor = () => useToasts((state) => state.floor)
