import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { mapCommentsQueryKey, mapCommentsQueryOptions } from '@/entities/comment'

// Вопрос агента виден сразу: пока карта открыта, кабинет спрашивает ветки раз в 5 с — тот же ответ ничего не
// перерисовывает.
const POLL = 5_000

// Ветки открытой карты. changedAt — время последнего изменения веток из ответа карты: сменилось — ветки
// перечитываются сразу, не дожидаясь опроса.
export function useMapComments(project: string, map: string, changedAt?: string | null) {
  const client = useQueryClient()
  const query = useQuery({ ...mapCommentsQueryOptions(project, map), refetchInterval: POLL })
  const seen = useRef(changedAt)
  useEffect(() => {
    if (changedAt === seen.current) return
    seen.current = changedAt
    void client.invalidateQueries({ queryKey: mapCommentsQueryKey(project, map) })
  }, [client, project, map, changedAt])
  return query
}
