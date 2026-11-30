import { queryOptions } from '@tanstack/react-query'
import { ApiError, apiClient } from '@/shared/api'
import { type Project, ProjectSchema } from '../model/schema'

export function projectQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ['project', slug],
    queryFn: async (): Promise<Project | null> => {
      try {
        return ProjectSchema.parse(await apiClient.get(`/v1/projects/${encodeURIComponent(slug)}`))
      } catch (error) {
        // Нет такого проекта — ответ, а не сбой: повторять запрос незачем.
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    staleTime: 60_000,
  })
}
