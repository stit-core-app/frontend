import { focusManager, onlineManager, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import { xpmMapQueryOptions } from './queries'

// Карта на экране живёт: раз в пять секунд кабинет берёт её у сервера заново — правки агента встают сами.
const POLL = 5_000
// Обновление короче этого — мгновенное: «Карта обновляется» не мигает на каждом опросе.
const SLOW = 800

export interface MapLive {
  // Связи нет: браузер без сети или сервер не ответил вовсе. Без связи правок не начинают.
  offline: boolean
  // Сервер отвечает ошибкой: новых правок кабинет не получает.
  stale: boolean
  retry: () => void
}

const subscribe = (listener: () => void) => onlineManager.subscribe(listener)
const online = () => onlineManager.isOnline()

// Карту на экран уже взяли: наблюдатели ниже лишь смотрят, как она живёт, и сами её не запрашивают. Каждый следит за
// своим полем запроса — опрос не перерисовывает тех, кому его время не нужно.
const observed = (project: string, map: string) => ({
  ...xpmMapQueryOptions(project, map),
  refetchOnMount: false,
})

// hold — новая версия не встаёт поверх незаписанной правки. Правку в пути опрос ждёт сам, а опрос, который уже
// шёл, её запись отменяет.
export function useMapLive(project: string, map: string, hold: boolean): MapLive {
  const client = useQueryClient()
  const { error, refetch } = useQuery(observed(project, map))
  const connected = useSyncExternalStore(subscribe, online)

  const poll = useEffectEvent(() => {
    if (hold || client.isMutating() > 0 || !focusManager.isFocused()) return
    void refetch({ cancelRefetch: false })
  })
  useEffect(() => {
    const timer = setInterval(() => poll(), POLL)
    return () => clearInterval(timer)
  }, [])

  // fetch без ответа сервера отказывает TypeError; ответ с ошибкой — ApiError, данные не по схеме — ZodError.
  const lost = error instanceof TypeError
  return {
    offline: !connected || lost,
    stale: error !== null && !lost,
    retry: () => void refetch(),
  }
}

// Когда карту на экране получили.
export function useMapShownAt(project: string, map: string): Date {
  const { dataUpdatedAt } = useQuery(observed(project, map))
  return new Date(dataUpdatedAt)
}

// Карту берут заново дольше мгновения.
export function useMapRefreshing(project: string, map: string): boolean {
  const { fetchStatus, dataUpdatedAt, errorUpdatedAt } = useQuery(observed(project, map))
  // Отметка — последний ответ до обновления, которое идёт: затянулось оно, а не прошлое.
  const stamp = `${dataUpdatedAt}/${errorUpdatedAt}`
  const fetching = fetchStatus === 'fetching'
  const [slow, setSlow] = useState<string | null>(null)
  useEffect(() => {
    if (!fetching) return
    const timer = setTimeout(() => setSlow(stamp), SLOW)
    return () => clearTimeout(timer)
  }, [fetching, stamp])
  return fetching && slow === stamp
}
