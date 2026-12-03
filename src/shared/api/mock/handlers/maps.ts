import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import clinicMap from '../seeds/clinic-map.json' with { type: 'json' }
import { type Journal, pendingOf, takenOf, unresolved } from './journal'
import { page } from './projects'
import { notFound, problem, signedIn, unauthorized } from './session'

// Содержание — у «Записи к врачу»: пример скилла xpm-deep-dive один в один, map.yaml в JSON. Остальные карты
// проектов — новые: дорожка без узлов.
const CONTENT = new Map<string, unknown>([['clinic/zapis-k-vrachu', clinicMap]])

const newMap = (name: string, status: string) => ({
  xpm: 4,
  map: { name, modality: 'как есть', status },
  lanes: [{ id: 'uchastnik', name: 'Участник', kind: 'актор' }],
  nodes: [],
})

const PassportSchema = z.looseObject({
  map: z.looseObject({ modality: z.string(), purpose: z.string().optional() }),
})

// Цель картирования — из паспорта карты, как у бэкенда: цели нет — поля нет.
function purposeOf(db: DB, map: MapRow) {
  const { purpose } = PassportSchema.parse(contentOf(db, map)).map
  return purpose === undefined ? {} : { purpose }
}

export type MapRow = ReturnType<DB['map']['getAll']>[number]

// Содержание карты: после правок — записанное, до них — из семян.
export function contentOf(db: DB, map: MapRow): unknown {
  if (map.content) return JSON.parse(map.content)
  const project = db.project.findFirst({ where: { id: { equals: map.projectId } } })
  return CONTENT.get(`${project?.org}/${map.map}`) ?? newMap(map.name, map.status)
}

// Только на чтение карту открывает лишь опись встроенного проекта; папку карты загрузили из файлов.
function summaryOf(map: MapRow) {
  const loaded = map.loadedAt === null ? {} : { loaded: { at: map.loadedAt, by: 'агент' } }
  return {
    map: map.map,
    name: map.name,
    ref: `xpm:map:${map.map}`,
    status: map.status,
    default: map.default,
    version: map.version,
    folder: map.readOnly
      ? {
          access: 'read-only',
          read_only_reason: 'встроенный проект кабинета',
          sync: 'ok',
          files_write: map.filesWrite,
          ...loaded,
        }
      : { access: 'editable', sync: 'ok', files_write: map.filesWrite, ...loaded },
  }
}

// Карточка перечня: модальность — из паспорта карты, как у бэкенда: правка паспорта меняет и перечень.
function cardOf(db: DB, journal: Journal, map: MapRow) {
  return {
    ...summaryOf(map),
    modality: PassportSchema.parse(contentOf(db, map)).map.modality,
    ...purposeOf(db, map),
    ...(map.lastChangeAt !== null &&
      map.lastChangeBy !== null && {
        last_change: { at: map.lastChangeAt, by: map.lastChangeBy },
      }),
    pending_count: map.pending + unresolved(journal.get(map.id)).length,
  }
}

// Новая карта — паспорт по схеме слоя; первая дорожка — «Потребитель», как у утилиты слоя.
const CreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  modality: z.enum(['как есть', 'как будет', 'гибрид']),
  purpose: z.string().max(300).optional(),
  boundary: z
    .object({ start: z.string().max(160).optional(), end: z.string().max(160).optional() })
    .optional(),
  context: z.string().max(300).optional(),
  pair: z.string().optional(),
  actor: z.string().optional(),
  request_id: z.string().min(1),
})

const LATIN: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'j',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
}

// Адрес карты — из названия транслитом в kebab-case, как у бэкенда.
const slugOf = (name: string) =>
  [...name.toLowerCase()]
    .map((letter) => LATIN[letter] ?? letter)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export const mapOf = (db: DB, project: string, map: string) =>
  db.map.findFirst({ where: { projectId: { equals: project }, map: { equals: map } } })

export function mapHandlers(db: DB, journal: Journal) {
  // Повтор request_id: то же тело — та же карта, другое — отказ.
  const created = new Map<string, { body: string; row: MapRow }>()
  return [
    http.post('/api/projects/:id/maps', async ({ params, request, cookies }) => {
      const user = signedIn(db, cookies)
      if (!user) return unauthorized()
      const project = db.project.findFirst({ where: { id: { equals: String(params.id) } } })
      if (!project) return problem(404, 'Not Found', 'EXCHANGE_PROJECT_NOT_FOUND')
      if (project.state === 'archived') {
        return problem(
          409,
          'Conflict',
          'EXCHANGE_PROJECT_ARCHIVED',
          'Проект в архиве, его только читают. Верните его из архива в списке проектов.',
        )
      }
      const body = CreateSchema.safeParse(await request.json().catch(() => null))
      const base = body.success ? slugOf(body.data.name) : ''
      if (!body.success || base === '') {
        return problem(422, 'Unprocessable Entity', 'EXCHANGE_INVALID_MAP')
      }
      const { request_id: key, actor = 'Потребитель', ...passport } = body.data
      const sent = JSON.stringify(body.data)
      const again = created.get(key)
      if (again) {
        return again.body === sent
          ? HttpResponse.json({ data: cardOf(db, journal, again.row) })
          : problem(422, 'Unprocessable Entity', 'EXCHANGE_REQUEST_ID_REUSED')
      }
      let slug = base
      for (let suffix = 2; mapOf(db, project.id, slug); suffix += 1) slug = `${base}-${suffix}`
      const row = db.map.create({
        id: `${project.id}/${slug}`,
        projectId: project.id,
        map: slug,
        name: passport.name,
        status: 'draft',
        readOnly: false,
        default: false,
        position: db.map.count({ where: { projectId: { equals: project.id } } }),
        version: 1,
        pending: 0,
        lastChangeAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        lastChangeBy: user.name,
        loadedAt: null,
        content: JSON.stringify({
          xpm: 4,
          map: { ...passport, status: 'draft' },
          lanes: [{ id: 'potrebitel', name: actor, kind: 'актор' }],
          nodes: [],
        }),
      })
      created.set(key, { body: sent, row })
      return HttpResponse.json({ data: cardOf(db, journal, row) })
    }),
    http.get('/api/projects/:id/maps', ({ params, request, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const project = db.project.findFirst({ where: { id: { equals: String(params.id) } } })
      if (!project) return notFound()
      const maps = db.map.findMany({
        where: { projectId: { equals: project.id } },
        orderBy: { position: 'asc' },
      })
      return HttpResponse.json(
        page(
          maps.map((map) => cardOf(db, journal, map)),
          new URL(request.url),
        ),
      )
    }),

    http.get('/api/projects/:id/maps/:map', ({ params, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return notFound()
      const content = contentOf(db, map)
      const entries = journal.get(map.id) ?? []
      return HttpResponse.json({
        data: {
          ...summaryOf(map),
          source: '',
          content,
          order: { stages: [], channels: [], nodes: [], zones: [], corridors: [] },
          pending: [
            ...Array.from({ length: map.pending }, (_, index) => ({
              n: index + 1,
              action: 'изменить',
              by: map.lastChangeBy ?? 'агент',
              at: map.lastChangeAt ?? '',
              state: 'допущение',
              refs: map.locked.slice(index, index + 1),
            })),
            ...pendingOf(content, entries),
          ],
          locked: [...takenOf(map.locked, entries)],
        },
      })
    }),
  ]
}
