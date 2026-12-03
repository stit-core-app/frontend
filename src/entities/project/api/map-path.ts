import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/shared/api'
import { projectQueryOptions } from './queries'

// Адрес карты у API: в адресе кабинета — org проекта, у API — id этой базы; проект уже в кеше, его загрузил маршрут.
export async function mapPath(client: QueryClient, project: string, map: string): Promise<string> {
  const found = await client.ensureQueryData(projectQueryOptions(project))
  const path = `/projects/${encodeURIComponent(found?.id ?? project)}/maps/${encodeURIComponent(map)}`
  if (!found) throw new ApiError(404, path)
  return path
}
