// Ключи React для списка, у пунктов которого нет id: сам текст, а у повтора — ещё его номер.
export function keyed<T>(
  items: readonly T[],
  text: (item: T) => string,
): { key: string; item: T }[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const own = text(item)
    const count = seen.get(own) ?? 0
    seen.set(own, count + 1)
    return { key: count > 0 ? `${own} ${count}` : own, item }
  })
}
