import { queryOptions } from '@tanstack/react-query'
import { mapPath } from '@/entities/project/@x/xpm-map'
import { apiClient } from '@/shared/api'
import { type XpmMapResponse, XpmMapResponseSchema } from '../model/schema'

export const xpmMapQueryKey = (project: string, map: string) => ['xpm-map', project, map] as const

export const xpmMapQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: xpmMapQueryKey(project, map),
    queryFn: async ({ client, signal }): Promise<XpmMapResponse> =>
      XpmMapResponseSchema.parse(
        await apiClient.get(await mapPath(client, project, map), { signal }),
      ).data,
  })
