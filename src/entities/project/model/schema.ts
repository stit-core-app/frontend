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

// Карта в перечне проекта (listMaps): папка, имя, статус слоя, модальность из паспорта, версия, доступ к папке,
// последняя правка и сколько правок ждут разбора.
export const MapCardSchema = z.object({
  map: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(['draft', 'stable']),
  modality: z.enum(['как есть', 'как будет', 'гибрид']),
  version: z.number().int().min(0),
  folder: z.object({ access: z.enum(['editable', 'read-only']) }),
  last_change: z.object({ at: z.string(), by: z.string() }).optional(),
  pending_count: z.number().int().min(0).default(0),
})

export const ProjectListSchema = list(ProjectViewSchema)

// Строка списка проектов: чей проект — заказчика или встроенный учебный — и в работе ли он.
export const ProjectSummaryListSchema = list(
  ProjectViewSchema.extend({
    origin: z.enum(['connected', 'builtin']),
    state: z.enum(['active', 'archived']),
  }),
)
export const MapCardListSchema = list(MapCardSchema)

export type MapCard = z.infer<typeof MapCardSchema>

export interface ProjectSummary {
  id: string
  slug: string
  name: string
  archived: boolean
}

// Карта проекта в кабинете: slug — папка карты в адресе; «только чтение» — не статус, а доступ: так открыты
// встроенные карты кабинета и папки без записи.
export interface ProjectMap {
  slug: string
  name: string
  status: MapCard['status']
  modality: MapCard['modality']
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
    modality: card.modality,
    readOnly: card.folder.access === 'read-only',
    version: card.version,
    pending: card.pending_count,
    lastChange: card.last_change,
  }
}
