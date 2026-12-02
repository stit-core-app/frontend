import { queryOptions } from '@tanstack/react-query'
import { ApiError, apiClient } from '@/shared/api'
import {
  MapCardListSchema,
  type Project,
  ProjectListSchema,
  type ProjectSummary,
  ProjectSummaryListSchema,
  toProjectMap,
} from '../model/schema'

// Страница списка бэкенда — сотня: больше карт у проекта и проектов у кабинета не бывает, список приходит целиком.
const PAGE_SIZE = 100

// Проект по адресу кабинета — org: бэкенд отбирает его по org, у остальных ручек — id этой базы.
export function projectQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ['project', slug],
    queryFn: async ({ signal }): Promise<Project | null> => {
      try {
        const projects = ProjectListSchema.parse(
          await apiClient.get(`/projects?org=${encodeURIComponent(slug)}&size=${PAGE_SIZE}`, {
            signal,
          }),
        ).data
        const project = projects.find(({ org }) => org === slug)
        if (!project) return null
        const maps = MapCardListSchema.parse(
          await apiClient.get(
            `/projects/${encodeURIComponent(project.id)}/maps?size=${PAGE_SIZE}`,
            {
              signal,
            },
          ),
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

// Проекты заказчиков по имени: встроенный учебный проект открывают из базы знаний, а не из этого списка.
export function projectsQueryOptions() {
  return queryOptions({
    queryKey: ['projects'],
    queryFn: async ({ signal }): Promise<ProjectSummary[]> =>
      ProjectSummaryListSchema.parse(await apiClient.get(`/projects?size=${PAGE_SIZE}`, { signal }))
        .data.filter(({ origin }) => origin === 'connected')
        .map(({ id, org, name, state }) => ({
          id,
          slug: org,
          name,
          archived: state === 'archived',
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
    staleTime: 60_000,
  })
}
