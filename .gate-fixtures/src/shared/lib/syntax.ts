// Синтаксические правила, которых у Biome нет, судит ESLint.
export function invalid(): RegExp {
  return new RegExp('[')
}

export function overwritten(): number {
  let value = 1
  value = 2
  return value
}
