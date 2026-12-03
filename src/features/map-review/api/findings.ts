import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import {
  answerFinding,
  type Finding,
  type FindingState,
  findingFailureOf,
  findingsPath,
  type MapFindings,
  mapFindingsQueryKey,
  mapFindingsQueryOptions,
  withFinding,
} from '@/entities/finding'
import { type XpmMapResponse, xpmMapQueryKey } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'

// Находки открытой карты. version — версия карты: записали правку — находки перечитываются, итог проверки сервис
// считает по записанным файлам.
export function useMapFindings(project: string, map: string, version: number) {
  const client = useQueryClient()
  const query = useQuery(mapFindingsQueryOptions(project, map))
  const seen = useRef(version)
  useEffect(() => {
    if (version === seen.current) return
    seen.current = version
    void client.invalidateQueries({ queryKey: mapFindingsQueryKey(project, map) })
  }, [client, project, map, version])
  return query
}

// Итог ответа: записан — null; нет — причина словами от сервиса (её может не быть).
export type AnswerResult = null | { detail: string | undefined }

// Ответ на находку с воротами правки. Карту загрузили из файлов — кабинет берёт её заново и повторяет один раз;
// находки уже нет — список заново, без сообщения.
export async function answer(
  client: QueryClient,
  project: string,
  map: string,
  finding: Finding,
  state: FindingState,
  why: string,
): Promise<AnswerResult> {
  const key = mapFindingsQueryKey(project, map)
  const seen = () =>
    client.getQueryData<XpmMapResponse>(xpmMapQueryKey(project, map))?.folder.loaded?.at ?? null
  const send = async () =>
    answerFinding(await findingsPath(client, project, map), finding, state, why, seen())
  try {
    let next: Finding
    try {
      next = await send()
    } catch (error) {
      if (findingFailureOf(error) !== 'reloaded') throw error
      await client.refetchQueries({ queryKey: xpmMapQueryKey(project, map), type: 'all' })
      next = await send()
    }
    client.setQueryData<MapFindings>(key, (list) => list && withFinding(list, next))
    void client.invalidateQueries({ queryKey: key })
    return null
  } catch (error) {
    void client.invalidateQueries({ queryKey: key })
    if (findingFailureOf(error) === 'gone') return null
    return { detail: error instanceof ApiError ? error.detail : undefined }
  }
}

export function useAnswer(project: string, map: string) {
  const client = useQueryClient()
  return (finding: Finding, state: FindingState, why: string) =>
    answer(client, project, map, finding, state, why)
}
