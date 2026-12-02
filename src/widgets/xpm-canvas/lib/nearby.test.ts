import { type Box, overlaps } from './geometry'
import { Nearby } from './nearby'

// Числа «наугад» с семенем: тест каждый раз тот же.
function random(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    return state / 2 ** 32
  }
}

describe('указатель «что рядом»', () => {
  it('отвечает так же, как перебор всех прямоугольников: с полем и без, и для длинных, что идут через много клеток', () => {
    const next = random(7)
    const boxAt = (long: number): Box => {
      const x = next() * 60 - 10
      const y = next() * 40 - 10
      return [x, y, x + next() * long, y + next() * 6]
    }
    const boxes = Array.from({ length: 90 }, (_, k) => boxAt(k % 10 === 0 ? 40 : 6))
    const nearby = new Nearby<Box>()
    for (const box of boxes) nearby.add(box, box)
    const answers = Array.from({ length: 600 }, (_, k) => {
      const query = boxAt(8)
      const pad = [0, 0.12, 1.5][k % 3] ?? 0
      const test = (box: Box) => overlaps(query, box, pad)
      return nearby.some(query, pad, test) === boxes.some(test)
    })

    expect(answers.every(Boolean)).toBe(true)
  })
})
