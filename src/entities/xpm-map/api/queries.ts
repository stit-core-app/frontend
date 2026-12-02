import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { projectQueryOptions } from '@/entities/project/@x/xpm-map'
import { ApiError, apiClient } from '@/shared/api'
import { type XpmMapResponse, XpmMapResponseSchema } from '../model/schema'

export const xpmMapQueryKey = (project: string, map: string) => ['xpm-map', project, map] as const

// Адрес карты у API: в адресе кабинета — org проекта, у API — id этой базы; проект уже в кеше, его загрузил маршрут.
export async function mapPath(client: QueryClient, project: string, map: string) {
  const found = await client.ensureQueryData(projectQueryOptions(project))
  const path = `/projects/${encodeURIComponent(found?.id ?? project)}/maps/${encodeURIComponent(map)}`
  if (!found) throw new ApiError(404, path)
  return path
}

export const xpmMapQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: xpmMapQueryKey(project, map),
    queryFn: async ({ client, signal }): Promise<XpmMapResponse> =>
      XpmMapResponseSchema.parse(
        await apiClient.get(await mapPath(client, project, map), { signal }),
      ).data,
  })
