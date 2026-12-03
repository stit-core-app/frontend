import { z } from 'zod/mini'

// Пустой список бэкенд отдаёт как null; total — сколько всего, страница бывает меньше списка.
const list = <T extends z.ZodMiniType>(item: T) =>
  z.pipe(
    z.object({
      data: z.pipe(
        z.nullable(z.array(item)),
        z.transform((items) => items ?? []),
      ),
      total: z.optional(z.int().check(z.minimum(0))),
    }),
    z.transform(({ data, total }) => ({ data, total: total ?? data.length })),
  )

// Проект — как его отдаёт бэкенд (listProjects): адрес в кабинете — org, у API — id этой базы; в работе или в архиве.
export const ProjectViewSchema = z.object({
  id: z.string().check(z.minLength(1)),
  org: z.string().check(z.minLength(1)),
  name: z.string().check(z.minLength(1)),
  state: z.enum(['active', 'archived']),
})

// Карта в перечне проекта (listMaps): папка, имя, статус слоя, модальность и цель картирования из паспорта, версия,
// доступ к папке, последняя правка и сколько правок ждут разбора. Цели в паспорте нет — поля нет.
export const MapCardSchema = z.object({
  map: z.string().check(z.minLength(1)),
  name: z.string().check(z.minLength(1)),
  status: z.enum(['draft', 'stable']),
  modality: z.enum(['как есть', 'как будет', 'гибрид']),
  purpose: z.optional(z.string()),
  version: z.int().check(z.minimum(0)),
  folder: z.object({ access: z.enum(['editable', 'read-only']) }),
  last_change: z.optional(z.object({ at: z.string(), by: z.string() })),
  pending_count: z._default(z.int().check(z.minimum(0)), 0),
  // Карта по умолчанию — «Как работать со stit-core»: её кабинет открывает после первого входа.
  default: z._default(z.boolean(), false),
})

export const ProjectListSchema = list(ProjectViewSchema)

// Строка списка проектов: чей проект — заказчика или встроенный — и в работе ли он; сведения строки — описание,
// сколько карт в работе, неразобранные правки по всем картам и когда их правили последний раз. Бэкенд без сведений —
// строка на одном имени.
export const ProjectSummaryListSchema = list(
  z.extend(ProjectViewSchema, {
    origin: z.enum(['connected', 'builtin']),
    description: z.pipe(
      z.optional(z.string()),
      z.transform((text) => text || undefined),
    ),
    maps: z.optional(z.int().check(z.minimum(0))),
    pending: z._default(z.int().check(z.minimum(0)), 0),
    last_change: z.optional(z.object({ at: z.string() })),
  }),
)
export const MapCardListSchema = list(MapCardSchema)

export type MapCard = z.infer<typeof MapCardSchema>

// Строка списка проектов: встроенные проекты кабинета идут первыми, по описи.
export interface ProjectSummary {
  id: string
  slug: string
  name: string
  builtin: boolean
  archived: boolean
  description: string | undefined
  maps: number | undefined
  pending: number
  lastChange: string | undefined
}

// Карта проекта в кабинете: slug — папка карты в адресе; «только чтение» — не статус, а доступ: так открыты папки без
// записи.
export interface ProjectMap {
  slug: string
  name: string
  status: MapCard['status']
  modality: MapCard['modality']
  purpose: string | undefined
  readOnly: boolean
  version: number
  pending: number
  lastChange: MapCard['last_change']
  isDefault: boolean
}

// Проект с картами: в архиве его только читают; mapsTotal — сколько карт всего, когда пришла лишь страница.
export interface Project {
  id: string
  slug: string
  name: string
  archived: boolean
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
    purpose: card.purpose,
    readOnly: card.folder.access === 'read-only',
    version: card.version,
    pending: card.pending_count,
    lastChange: card.last_change,
    isDefault: card.default,
  }
}
