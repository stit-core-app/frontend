import { queryOptions } from '@tanstack/react-query'
import { ApiError, apiClient } from '@/shared/api'
import { MapCardListSchema, type Project, ProjectListSchema, toProjectMap } from '../model/schema'

// Проект по адресу кабинета — org: бэкенд отбирает его по org, у остальных ручек — id этой базы. Карты — одной
// страницей: больше сотни карт у проекта не бывает.
export function projectQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ['project', slug],
    queryFn: async ({ signal }): Promise<Project | null> => {
      try {
        const projects = ProjectListSchema.parse(
          await apiClient.get(`/projects?org=${encodeURIComponent(slug)}&size=100`, { signal }),
        ).data
        const project = projects.find(({ org }) => org === slug)
        if (!project) return null
        const maps = MapCardListSchema.parse(
          await apiClient.get(`/projects/${encodeURIComponent(project.id)}/maps?size=100`, {
            signal,
          }),
        ).data
        return {
          id: project.id,
          slug: project.org,
          name: project.name,
          maps: maps.map(toProjectMap),
        }
      } catch (error) {
        // Проект пропал между запросами — ответ, а не сбой: повторять запрос незачем.
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    staleTime: 60_000,
  })
}
