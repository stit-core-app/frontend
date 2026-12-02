import { z } from 'zod'

// Пустой список бэкенд отдаёт как null; total — сколько всего, страница бывает меньше списка.
const list = <T extends z.ZodType>(item: T) =>
  z
    .object({
      data: z
        .array(item)
        .nullable()
        .transform((items) => items ?? []),
      total: z.number().int().min(0).optional(),
    })
    .transform(({ data, total }) => ({ data, total: total ?? data.length }))

// Проект — как его отдаёт бэкенд (listProjects): адрес в кабинете — org, у API — id этой базы; в работе или в архиве.
export const ProjectViewSchema = z.object({
  id: z.string().min(1),
  org: z.string().min(1),
  name: z.string().min(1),
  state: z.enum(['active', 'archived']),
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
  // Ссылка — карта встроенного проекта: org — проект, где она живёт и где её открывают. У своей карты поля нет.
  link: z.object({ org: z.string().min(1) }).optional(),
})

export const ProjectListSchema = list(ProjectViewSchema)

// Строка списка проектов: чей проект — заказчика или встроенный учебный — и в работе ли он.
export const ProjectSummaryListSchema = list(
  ProjectViewSchema.extend({
    origin: z.enum(['connected', 'builtin']),
  }),
)
export const MapCardListSchema = list(MapCardSchema)

export type MapCard = z.infer<typeof MapCardSchema>

// Строка списка проектов: встроенный учебный проект кабинета закреплён первым, его имя в кабинете — строка интерфейса.
export interface ProjectSummary {
  id: string
  slug: string
  name: string
  builtin: boolean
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

// Ссылка в перечне проекта — карта встроенного проекта: org — адрес проекта, где её открывают.
export interface LinkedMap extends ProjectMap {
  org: string
}

// Проект с картами: в архиве его только читают. Ссылки — первыми в перечне, за ними свои карты; mapsTotal — сколько
// карточек всего, со ссылками, когда пришла лишь страница.
export interface Project {
  id: string
  slug: string
  name: string
  archived: boolean
  links: LinkedMap[]
  maps: ProjectMap[]
  mapsTotal: number
}

// Проекты страницей списка: total — сколько их всего, со встроенным.
export interface ProjectSummaries {
  projects: ProjectSummary[]
  total: number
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
