// Островок под указателем стоит на месте, пока помещается левее панели: кнопка не уходит из-под указателя.
export interface Held {
  // Сколько закрывала панель, когда на островок навели указатель: от этого он стоял там, где стоит.
  cover: number
  // Сколько панель может закрыть справа, не накрыв островок на этом месте.
  room: number
}

// Сколько закрыто справа для места островка: он стоит посередине того, что левее.
export const islandCover = (cover: number, held: Held | null) =>
  held !== null && cover <= held.room ? held.cover : cover

// Следующая кнопка островка по стрелке, Home и End; другая клавиша — null.
export function roveTo(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count
  if (key === 'ArrowLeft') return (at - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
