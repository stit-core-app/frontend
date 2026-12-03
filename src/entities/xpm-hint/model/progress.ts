import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ProgressState {
  done: string[]
  places: Record<string, number>
  markDone: (lesson: string) => void
  rememberPlace: (lesson: string, top: number) => void
}

// Пройденные статьи и место в каждой статье помнит браузер: такой записи нет ни в общем контексте, ни в бэкенде.
// Статья пройдена, когда с неё нажали «Дальше»; место — прокрутка статьи, к нему статья возвращается.
export const useLessonProgress = create<ProgressState>()(
  persist(
    (set) => ({
      done: [],
      places: {},
      markDone: (lesson) =>
        set((state) => (state.done.includes(lesson) ? state : { done: [...state.done, lesson] })),
      rememberPlace: (lesson, top) =>
        set((state) => ({ places: { ...state.places, [lesson]: top } })),
    }),
    { name: 'app.learning.v1' },
  ),
)
