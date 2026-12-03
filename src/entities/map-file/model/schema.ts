import { z } from 'zod'

// Пустой список бэкенд отдаёт как null.
const listOf = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .nullable()
    .transform((items) => items ?? [])

// Как файл относится к базе: written — записан из неё и база не впереди, behind — база впереди, changed — изменён в
// обход кабинета, missing — файла нет, outside — пишет не кабинет, unchecked — сверить не с чем, unreadable — файл есть,
// но текстом его не показать. Список открыт: новое слово бэкенда дерево не роняет.
const FileStateSchema = z.string().min(1)

// Файл папки карты (listMapFiles): путь — от корня стратегии; размер и время — с диска, у отсутствующего файла null.
// Пишет его кабинет после каждой правки, кабинет утилитой слоя (map.md), кабинет после проверки и ответов (находки)
// или агент.
export const MapFileSchema = z.object({
  name: z.string().min(1),
  path: z.string().min(1),
  role: z.string(),
  writer: z.enum(['app', 'app-build', 'findings', 'agent']),
  exists: z.boolean(),
  size: z.number().int().min(0).nullable(),
  modified_at: z.string().nullable(),
  state: FileStateSchema,
})

// Папки карты: map — файлы слоя и общего контекста, prep — подготовки встреч. sync — сверка папки с диском,
// written_at — последняя запись файлов из базы, loaded — последняя загрузка из файлов; не было — поля нет. root —
// корень стратегии, как её подключили; у встроенного проекта его нет.
export const MapFilesResponseSchema = z.object({
  data: z.object({
    map: z.string().min(1),
    name: z.string(),
    root: z.string().min(1).optional(),
    sync: z.enum(['ok', 'behind', 'changed', 'missing']),
    // Пишет ли кабинет файлы карты на этом устройстве — как у getMap.
    files_write: z.enum(['open', 'closed', 'unavailable']).optional(),
    written_at: z.string().optional(),
    loaded: z.object({ by: z.string(), at: z.string() }).optional(),
    groups: listOf(z.object({ id: z.enum(['map', 'prep']), files: listOf(MapFileSchema) })),
  }),
})

// Файл текстом (getMapFile): UTF-8 как есть и его отпечаток.
export const MapFileTextResponseSchema = z.object({
  data: z.object({
    name: z.string().min(1),
    path: z.string().min(1),
    size: z.number().int().min(0).nullable(),
    modified_at: z.string().nullable(),
    sha256: z.string(),
    state: FileStateSchema,
    text: z.string(),
  }),
})

export type MapFile = z.infer<typeof MapFileSchema>
export type MapFiles = z.infer<typeof MapFilesResponseSchema>['data']
export type MapFileGroup = MapFiles['groups'][number]
export type MapFileText = z.infer<typeof MapFileTextResponseSchema>['data']
