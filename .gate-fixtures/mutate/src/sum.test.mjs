import { expect, it } from 'vitest'
import { sum } from './sum.mjs'

it('складывает', () => {
  expect(sum(1, 2)).toBe(3)
})
