import { z } from 'zod'

// Пустой список бэкенд отдаёт как null.
const list = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z
      .array(item)
      .nullable()
      .transform((items) => items ?? []),
  })

// Проект — как его отдаёт бэкенд (listProjects): адрес в кабинете — org, у API — id этой базы.
export const ProjectViewSchema = z.object({
  id: z.string().min(1),
  org: z.string().min(1),
  name: z.string().min(1),
})

// Карта в перечне проекта (listMaps): папка, имя, статус слоя, версия, доступ к папке, последняя правка и сколько
// правок ждут разбора.
export const MapCardSchema = z.object({
  map: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(['draft', 'stable']),
  version: z.number().int().min(0),
  folder: z.object({ access: z.enum(['editable', 'read-only']) }),
  last_change: z.object({ at: z.string(), by: z.string() }).optional(),
  pending_count: z.number().int().min(0).default(0),
})

export const ProjectListSchema = list(ProjectViewSchema)
export const MapCardListSchema = list(MapCardSchema)

export type MapCard = z.infer<typeof MapCardSchema>

// Карта проекта в кабинете: slug — папка карты в адресе; «только чтение» — не статус, а доступ: так открыты
// встроенные карты кабинета и папки без записи.
export interface ProjectMap {
  slug: string
  name: string
  status: MapCard['status']
  readOnly: boolean
  version: number
  pending: number
  lastChange: MapCard['last_change']
}

export interface Project {
  id: string
  slug: string
  name: string
  maps: ProjectMap[]
}

export function toProjectMap(card: MapCard): ProjectMap {
  return {
    slug: card.map,
    name: card.name,
    status: card.status,
    readOnly: card.folder.access === 'read-only',
    version: card.version,
    pending: card.pending_count,
    lastChange: card.last_change,
  }
}
