import { create } from 'zustand'

// Удалённая ветка, которую можно вернуть: «Отменить» в уведомлении и Ctrl+Z. at — когда удалили: правка карты после
// удаления забирает Ctrl+Z себе.
export interface Removed {
  where: string
  home: string
  id: number
  toast: number
  at: number
}

// Запись не прошла: у какого элемента сказать и что повторить.
export interface Failed {
  where: string
  home: string
  retry: () => Promise<boolean>
}

// Удалённую ветку не вернуть — карту загрузили из файлов после удаления: у какого элемента об этом сказать.
export interface Lost {
  where: string
  home: string
}

// Ветка, к которой ведёт строка списка карты: панель элемента раскрывает «Комментарии» и прокручивает к ней.
export interface Target {
  where: string
  home: string
  id: number
}

interface CommentsUi {
  removed: Removed | null
  failed: Failed | null
  lost: Lost | null
  target: Target | null
}

export const useCommentsUi = create<CommentsUi>()(() => ({
  removed: null,
  failed: null,
  lost: null,
  target: null,
}))
