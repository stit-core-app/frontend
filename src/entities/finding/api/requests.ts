import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { projectQueryOptions } from '@/entities/project/@x/finding'
import { ApiError, apiClient } from '@/shared/api'
import {
  type Finding,
  FindingResponseSchema,
  type FindingState,
  type MapFindings,
  MapFindingsResponseSchema,
} from '../model/schema'

export const mapFindingsQueryKey = (project: string, map: string) =>
  ['findings', project, map] as const

// Адрес находок карты у API: в адресе кабинета — org проекта, у API — id этой базы.
export async function findingsPath(client: QueryClient, project: string, map: string) {
  const found = await client.ensureQueryData(projectQueryOptions(project))
  const path = `/projects/${encodeURIComponent(found?.id ?? project)}/maps/${encodeURIComponent(map)}/findings`
  if (!found) throw new ApiError(404, path)
  return path
}

// Находки карты — свой источник, отдельно от карты: не ответила проверка — карта работает.
export const mapFindingsQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: mapFindingsQueryKey(project, map),
    queryFn: async ({ client, signal }): Promise<MapFindings> =>
      MapFindingsResponseSchema.parse(
        await apiClient.get(await findingsPath(client, project, map), { signal }),
      ).data,
  })

// Ответ на находку по её ключу: «править», «принята» и «ложная» — с причиной у двух последних; «открыта» снимает ответ.
// Ворота — как у правки: отметка загрузки, с которой кабинет видел карту.
export async function answerFinding(
  path: string,
  { code, ref, field }: Pick<Finding, 'code' | 'ref' | 'field'>,
  answer: FindingState,
  why: string,
  seen: string | null,
): Promise<Finding> {
  const body = {
    code,
    ref,
    field: field ?? null,
    answer,
    ...(why !== '' && { why }),
    seen_load: seen,
  }
  return FindingResponseSchema.parse(await apiClient.post(`${path}/answer`, { body })).data
}
