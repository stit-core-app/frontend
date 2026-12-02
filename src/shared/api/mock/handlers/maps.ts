import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import clinicMap from '../seeds/clinic-map.json' with { type: 'json' }
import { page } from './projects'
import { notFound, signedIn, unauthorized } from './session'

// Содержание — у «Записи к врачу»: пример скилла xpm-deep-dive один в один, map.yaml в JSON. Остальные карты
// проектов — новые: дорожка без узлов.
const CONTENT = new Map<string, unknown>([['klinika/zapis-k-vrachu', clinicMap]])

const newMap = (name: string, status: string) => ({
  xpm: 4,
  map: { name, modality: 'как есть', status },
  lanes: [{ id: 'uchastnik', name: 'Участник', kind: 'актор' }],
  nodes: [],
})

const PassportSchema = z.looseObject({ map: z.looseObject({ modality: z.string() }) })

export type MapRow = ReturnType<DB['map']['getAll']>[number]

// Содержание карты: после правок — записанное, до них — из семян.
export function contentOf(db: DB, map: MapRow): unknown {
  if (map.content) return JSON.parse(map.content)
  const project = db.project.findFirst({ where: { id: { equals: map.projectId } } })
  return CONTENT.get(`${project?.org}/${map.map}`) ?? newMap(map.name, map.status)
}

// Только на чтение открыты встроенные карты кабинета и папки заказчика без записи; папку заказчика загрузил агент.
function summaryOf(db: DB, map: MapRow) {
  const loaded = map.loadedAt === null ? {} : { loaded: { at: map.loadedAt, by: 'агент' } }
  const project = db.project.findFirst({ where: { id: { equals: map.projectId } } })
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
          read_only_reason:
            project?.origin === 'builtin'
              ? 'встроенный проект кабинета'
              : 'папка стратегии открыта только на чтение',
          sync: 'ok',
          ...loaded,
        }
      : { access: 'editable', sync: 'ok', ...loaded },
  }
}

// Карточка перечня: модальность — из паспорта карты, как у бэкенда: правка паспорта меняет и перечень.
function cardOf(db: DB, map: MapRow) {
  return {
    ...summaryOf(db, map),
    modality: PassportSchema.parse(contentOf(db, map)).map.modality,
    ...(map.lastChangeAt !== null &&
      map.lastChangeBy !== null && {
        last_change: { at: map.lastChangeAt, by: map.lastChangeBy },
      }),
    pending_count: map.pending,
  }
}

// У проекта заказчика первой идёт ссылка на карту по умолчанию встроенного проекта; её нет — ссылки нет.
function linksOf(db: DB, project: { origin: string }) {
  if (project.origin === 'builtin') return []
  const guide = db.map.findFirst({ where: { default: { equals: true } } })
  const home = db.project.findFirst({ where: { id: { equals: guide?.projectId ?? '' } } })
  if (!guide || !home) return []
  return [{ ...cardOf(db, guide), link: { project: home.id, org: home.org } }]
}

export const mapOf = (db: DB, project: string, map: string) =>
  db.map.findFirst({ where: { projectId: { equals: project }, map: { equals: map } } })

export function mapHandlers(db: DB) {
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
          [...linksOf(db, project), ...maps.map((map) => cardOf(db, map))],
          new URL(request.url),
        ),
      )
    }),

    http.get('/api/projects/:id/maps/:map', ({ params, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return notFound()
      return HttpResponse.json({
        data: {
          ...summaryOf(db, map),
          source: '',
          content: contentOf(db, map),
          order: { stages: [], channels: [], nodes: [], zones: [], corridors: [] },
          pending: Array.from({ length: map.pending }, (_, index) => ({
            n: index + 1,
            action: 'изменить',
            by: map.lastChangeBy ?? 'агент',
            at: map.lastChangeAt ?? '',
            state: 'допущение',
            refs: map.locked.slice(index, index + 1),
          })),
          locked: map.locked,
        },
      })
    }),
  ]
}
