import { queryOptions } from '@tanstack/react-query'
import { ApiError, apiClient } from '@/shared/api'
import {
  MapCardListSchema,
  type Project,
  ProjectListSchema,
  type ProjectSummaries,
  ProjectSummaryListSchema,
  toProjectMap,
} from '../model/schema'

// Страница списка бэкенда — сотня; что не вошло, экран называет числом: «Показано 100 из 150».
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
        )
        // Ссылку от своей карты отличает только link: адрес у них может совпасть.
        return {
          id: project.id,
          slug: project.org,
          name: project.name,
          archived: project.state === 'archived',
          links: maps.data.flatMap((card) =>
            card.link === undefined ? [] : [{ ...toProjectMap(card), org: card.link.org }],
          ),
          maps: maps.data.filter((card) => card.link === undefined).map(toProjectMap),
          mapsTotal: maps.total,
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

// Проекты в порядке бэкенда: встроенный учебный первым, за ним проекты заказчиков по имени; своей сортировки нет.
export function projectsQueryOptions() {
  return queryOptions({
    queryKey: ['projects'],
    queryFn: async ({ signal }): Promise<ProjectSummaries> => {
      const { data, total } = ProjectSummaryListSchema.parse(
        await apiClient.get(`/projects?size=${PAGE_SIZE}`, { signal }),
      )
      return {
        projects: data.map(({ id, org, name, origin, state }) => ({
          id,
          slug: org,
          name,
          builtin: origin === 'builtin',
          archived: state === 'archived',
        })),
        total,
      }
    },
    staleTime: 60_000,
  })
}
