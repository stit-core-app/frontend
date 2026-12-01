import { invariant } from '@/shared/lib'

// Раскладка ходит по индексам и ключам, которые построила сама: пустое место — её ошибка, а не ошибка карты.
export function need<T>(value: T | null | undefined): T {
  invariant(value !== undefined && value !== null, 'раскладка карты обратилась к пустому месту')
  return value
}

export const get = <K, V>(map: ReadonlyMap<K, V>, key: K): V => need(map.get(key))

export const nth = <T>(list: readonly T[], index: number): T => need(list.at(index))

export function append<K, V>(map: Map<K, V[]>, key: K, ...values: V[]) {
  map.set(key, [...(map.get(key) ?? []), ...values])
}
