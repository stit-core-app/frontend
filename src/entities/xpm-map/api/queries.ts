import { queryOptions } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { type XpmMapResponse, XpmMapResponseSchema } from '../model/schema'

export const xpmMapQueryKey = (project: string, map: string) => ['xpm-map', project, map] as const

export const xpmMapQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: xpmMapQueryKey(project, map),
    queryFn: async ({ signal }): Promise<XpmMapResponse> =>
      XpmMapResponseSchema.parse(
        await apiClient.get(
          `/v1/projects/${encodeURIComponent(project)}/maps/${encodeURIComponent(map)}`,
          { signal },
        ),
      ),
  })
