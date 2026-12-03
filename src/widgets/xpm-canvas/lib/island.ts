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

// Поле у краёв видимой части, ближе которого островок не встаёт.
export const ISLAND_EDGE = 16

// Значки сведений уходят в «Ещё», когда островок со всеми значками шире видимой части без полей. Один значок не
// прячется: «Ещё» на его месте ничего не выгадает. Островок не намерен — раскладки нет, прятать нечего.
export const islandNarrow = (wide: number, room: number, facts: number) =>
  facts > 1 && wide > 0 && wide > room - 2 * ISLAND_EDGE

// Следующая кнопка островка по стрелке, Home и End; другая клавиша — null.
export function roveTo(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count
  if (key === 'ArrowLeft') return (at - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
