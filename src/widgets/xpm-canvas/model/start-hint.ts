import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface StartHintState {
  closed: boolean
  close: () => void
}

// Подсказку у начала карты закрывают крестиком один раз: закрытую этот браузер больше не показывает ни на одной карте.
// Хранилище недоступно — подсказка видна при каждом входе.
export const useStartHint = create<StartHintState>()(
  persist(
    (set) => ({
      closed: false,
      close: () => {
        try {
          set({ closed: true })
        } catch {
          // запомнить не вышло — хранилище полно или закрыто: подсказка закрыта до перезагрузки
        }
      },
    }),
    { name: 'app.start-hint.v1' },
  ),
)
