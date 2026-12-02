import { queryOptions } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import {
  type MapFiles,
  MapFilesResponseSchema,
  type MapFileText,
  MapFileTextResponseSchema,
} from '../model/schema'

// project — id проекта у API: адрес кабинета (org) в id переводит маршрут проекта.
const filesPath = (project: string, map: string) =>
  `/projects/${encodeURIComponent(project)}/maps/${encodeURIComponent(map)}/files`

export const mapFilesQueryKey = (project: string, map: string) =>
  ['map-files', project, map] as const

export const mapFilesQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: mapFilesQueryKey(project, map),
    queryFn: async ({ signal }): Promise<MapFiles> =>
      MapFilesResponseSchema.parse(await apiClient.get(filesPath(project, map), { signal })).data,
  })

export const mapFileQueryOptions = (project: string, map: string, name: string) =>
  queryOptions({
    queryKey: [...mapFilesQueryKey(project, map), name] as const,
    queryFn: async ({ signal }): Promise<MapFileText> =>
      MapFileTextResponseSchema.parse(
        await apiClient.get(`${filesPath(project, map)}/${encodeURIComponent(name)}`, { signal }),
      ).data,
  })
