import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { projectQueryOptions } from '@/entities/project/@x/comment'
import { ApiError, apiClient } from '@/shared/api'
import {
  type MapComments,
  MapCommentsResponseSchema,
  type Thread,
  ThreadResponseSchema,
} from '../model/schema'

export const mapCommentsQueryKey = (project: string, map: string) =>
  ['comments', project, map] as const

// Адрес веток карты у API: в адресе кабинета — org проекта, у API — id этой базы; проект уже в кеше, его загрузил
// маршрут.
export async function commentsPath(client: QueryClient, project: string, map: string) {
  const found = await client.ensureQueryData(projectQueryOptions(project))
  const path = `/projects/${encodeURIComponent(found?.id ?? project)}/maps/${encodeURIComponent(map)}/comments`
  if (!found) throw new ApiError(404, path)
  return path
}

// Все ветки карты одним списком: панель элемента берёт свои по адресу, островок и список карты — все.
export const mapCommentsQueryOptions = (project: string, map: string) =>
  queryOptions({
    queryKey: mapCommentsQueryKey(project, map),
    queryFn: async ({ client, signal }): Promise<MapComments> =>
      MapCommentsResponseSchema.parse(
        await apiClient.get(await commentsPath(client, project, map), { signal }),
      ).data,
  })

// Новая ветка: адрес элемента, поле (нет — обо всём элементе) и первая запись.
export interface NewThread {
  ref: string
  field?: string | undefined
  text: string
}

const thread = async (call: Promise<unknown>): Promise<Thread> =>
  ThreadResponseSchema.parse(await call).data

// Запись веток проходит те же ворота, что правка карты: отметка загрузки из файлов, с которой кабинет видел карту
// (загрузки не было — null); новая ветка и ответ несут ещё ключ запроса — повтор с ним сервер второй раз не пишет.
export const commentApi = {
  post: (path: string, { ref, field, text }: NewThread, seen: string | null, requestId: string) =>
    thread(
      apiClient.post(path, {
        body: { ref, ...(field && { field }), text, seen_load: seen, request_id: requestId },
      }),
    ),
  reply: (path: string, id: number, text: string, seen: string | null, requestId: string) =>
    thread(
      apiClient.post(`${path}/${id}/posts`, {
        body: { text, seen_load: seen, request_id: requestId },
      }),
    ),
  state: (path: string, id: number, state: Thread['state'], seen: string | null) =>
    thread(apiClient.post(`${path}/${id}/state`, { body: { state, seen_load: seen } })),
  remove: async (path: string, id: number, seen: string | null) => {
    const query = seen === null ? '' : `?seen_load=${encodeURIComponent(seen)}`
    await apiClient.delete(`${path}/${id}${query}`)
  },
  restore: (path: string, id: number, seen: string | null) =>
    thread(apiClient.post(`${path}/${id}/restore`, { body: { seen_load: seen } })),
}
