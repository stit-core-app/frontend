import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// Текст читается с диска, а не импортом: связи теста с файлом vitest related не видит.
it('здоровается', () => {
  expect(readFileSync(new URL('./greeting.txt', import.meta.url), 'utf8')).toBe('привет\n')
})
