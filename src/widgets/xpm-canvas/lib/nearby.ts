import type { Box } from './geometry'

// Сторона клетки указателя, в d: подпись и знак ложатся в одну-две клетки.
const CELL = 4
// Номер клетки по столбцу и строке. Карта шире — номера совпадают, и рядом найдётся лишнее: проверка отсеет его.
const SPAN = 1024

const key = (column: number, row: number) => (column + SPAN) * 4 * SPAN + (row + SPAN)

// Что лежит рядом: предмет записан во все клетки своего прямоугольника. Проверка места спрашивает только клетки
// рядом с ним — ответ тот же, что у перебора всех предметов, а работы в десятки раз меньше.
export class Nearby<T> {
  readonly #cells = new Map<number, T[]>()

  add([x0, y0, x1, y1]: Box, item: T) {
    for (let column = Math.floor(x0 / CELL); column <= Math.floor(x1 / CELL); column += 1) {
      for (let row = Math.floor(y0 / CELL); row <= Math.floor(y1 / CELL); row += 1) {
        const cell = key(column, row)
        const items = this.#cells.get(cell)
        if (items) items.push(item)
        else this.#cells.set(cell, [item])
      }
    }
  }

  // Есть ли у прямоугольника, раздутого на pad, предмет, для которого test верен.
  some([x0, y0, x1, y1]: Box, pad: number, test: (item: T) => boolean): boolean {
    const right = Math.floor((x1 + pad) / CELL)
    const bottom = Math.floor((y1 + pad) / CELL)
    for (let column = Math.floor((x0 - pad) / CELL); column <= right; column += 1) {
      for (let row = Math.floor((y0 - pad) / CELL); row <= bottom; row += 1) {
        if (this.#cells.get(key(column, row))?.some(test)) return true
      }
    }
    return false
  }
}
