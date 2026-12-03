import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import clinicMap from '../seeds/clinic-map.json' with { type: 'json' }
import { type Journal, pendingOf, takenOf, unresolved } from './journal'
import { page } from './projects'
import { notFound, signedIn, unauthorized } from './session'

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
          ...loaded,
        }
      : { access: 'editable', sync: 'ok', ...loaded },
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

export const mapOf = (db: DB, project: string, map: string) =>
  db.map.findFirst({ where: { projectId: { equals: project }, map: { equals: map } } })

export function mapHandlers(db: DB, journal: Journal) {
  return [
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
