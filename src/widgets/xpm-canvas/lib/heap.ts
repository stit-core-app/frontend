import { nth } from './access'

// Очередь с приоритетом для поиска пути: первым выходит меньший вес, при равных — поставленный раньше.
export class Heap<T> {
  readonly #items: { weight: number; turn: number; value: T }[] = []
  #turn = 0

  push(weight: number, value: T) {
    const items = this.#items
    items.push({ weight, turn: this.#turn, value })
    this.#turn += 1
    for (let at = items.length - 1; at > 0; ) {
      const up = (at - 1) >> 1
      if (!this.#before(at, up)) return
      this.#swap(at, up)
      at = up
    }
  }

  pop(): { weight: number; value: T } | undefined {
    const items = this.#items
    const top = items[0]
    const last = items.pop()
    if (top === undefined || last === undefined || items.length === 0) return top
    items[0] = last
    for (let at = 0; ; ) {
      let next = at
      const left = 2 * at + 1
      if (left < items.length && this.#before(left, next)) next = left
      if (left + 1 < items.length && this.#before(left + 1, next)) next = left + 1
      if (next === at) return top
      this.#swap(at, next)
      at = next
    }
  }

  #before(a: number, b: number): boolean {
    const x = nth(this.#items, a)
    const y = nth(this.#items, b)
    return x.weight < y.weight || (x.weight === y.weight && x.turn < y.turn)
  }

  #swap(a: number, b: number) {
    const x = nth(this.#items, a)
    this.#items[a] = nth(this.#items, b)
    this.#items[b] = x
  }
}
