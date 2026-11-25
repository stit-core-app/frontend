// @ts-nocheck
export function wrong(): number {
  // @ts-expect-error
  return 'строка'
}
