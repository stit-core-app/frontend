import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import type { ScenarioName } from '../scenarios'
import { contentOf, type MapRow, mapOf } from './maps'
import { problem, signedIn, unauthorized } from './session'

// Файлы карты, изменённые в обход кабинета, — в сценарии stale: в файле карты у первого узла другое имя. Перенос или
// перезапись сводят файлы и кабинет, и до пересборки ручек — нового сеанса мока или сценария — карта в ладу с файлами.
const settled = new WeakMap<DB, Set<string>>()

export const filesChanged = (db: DB, scenario: ScenarioName, map: MapRow) =>
  scenario === 'stale' && !settled.get(db)?.has(map.id)

const BodySchema = z.strictObject({
  mode: z.enum(['preview', 'confirm']),
  seen_files: z.array(z.strictObject({ name: z.string(), sha256: z.string() })).nullish(),
})

const NodesSchema = z.looseObject({
  nodes: z.array(z.looseObject({ id: z.string(), type: z.string(), name: z.string() })),
})

// Отпечаток файла карты меняет каждая правка: подтверждение после новой правки — не по показу.
const fingerprints = (map: MapRow) =>
  [
    { name: `docs/xpm/${map.map}/map.yaml`, sha256: `map-${map.version}` },
    { name: `docs/xpm/${map.map}/map.changes.yaml`, sha256: `changes-${map.version}` },
  ] as const

const IN_FILES = ' — по файлам'

// Перенос: имя первого узла в файле — с припиской.
function transferOf(db: DB, map: MapRow) {
  const [first] = NodesSchema.parse(contentOf(db, map)).nodes
  if (!first) return []
  return [
    {
      ref: `xpm:${first.type}:${map.map}/${first.id}`,
      field: 'name',
      op: 'изменение',
      before: first.name,
      after: `${first.name}${IN_FILES}`,
    },
  ]
}

const sameFiles = (map: MapRow, seen: { name: string; sha256: string }[] | null | undefined) =>
  JSON.stringify(seen ?? []) === JSON.stringify(fingerprints(map))

export function syncHandlers(db: DB, scenario: ScenarioName) {
  const own = new Set<string>()
  settled.set(db, own)
  const settle = (map: MapRow) => own.add(map.id)

  return [
    http.post('/api/projects/:id/maps/:map/load', async ({ params, request, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return problem(404, 'Not Found', 'EXCHANGE_MAP_NOT_FOUND')
      const body = BodySchema.safeParse(await request.json().catch(() => null)).data
      if (!body) return problem(422, 'Unprocessable Entity', 'VALIDATION_FAILED')
      const changed = filesChanged(db, scenario, map)
      const plan = {
        case: changed ? 'load-or-overwrite' : 'unchanged',
        files: fingerprints(map),
        losses: [],
        new: [],
        changed_inside: [],
        transfer: changed ? transferOf(db, map) : [],
        findings: [],
      }
      if (body.mode === 'preview' || !changed) return HttpResponse.json({ data: plan })
      if (!sameFiles(map, body.seen_files)) {
        return problem(
          409,
          'Conflict',
          'EXCHANGE_LOAD_PREVIEW_STALE',
          'Файлы карты изменились после показа. Покажите загрузку снова.',
        )
      }
      const content = NodesSchema.parse(contentOf(db, map))
      const [first] = content.nodes
      if (first) first.name = `${first.name}${IN_FILES}`
      const at = new Date().toISOString()
      db.map.update({
        where: { id: { equals: map.id } },
        data: { content: JSON.stringify(content), version: map.version + 1, loadedAt: at },
      })
      settle(map)
      return HttpResponse.json({ data: { ...plan, loaded: { by: 'Аналитик проекта', at } } })
    }),

    http.post('/api/projects/:id/maps/:map/overwrite', async ({ params, request, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return problem(404, 'Not Found', 'EXCHANGE_MAP_NOT_FOUND')
      if (map.readOnly) return problem(409, 'Conflict', 'EXCHANGE_MAP_READ_ONLY')
      const body = BodySchema.safeParse(await request.json().catch(() => null)).data
      if (!body) return problem(422, 'Unprocessable Entity', 'VALIDATION_FAILED')
      const changed = filesChanged(db, scenario, map)
      const [yaml, journal] = fingerprints(map)
      const files = [
        { ...yaml, state: changed ? 'replace' : 'same' },
        { ...journal, state: 'same' },
      ]
      const replaced = changed ? [yaml.name] : []
      if (body.mode === 'preview') {
        return HttpResponse.json({ data: { files, replaced, written: false } })
      }
      if (!sameFiles(map, body.seen_files)) {
        return problem(
          409,
          'Conflict',
          'EXCHANGE_OVERWRITE_PREVIEW_STALE',
          'Файлы карты изменились после показа. Покажите перезапись снова.',
        )
      }
      settle(map)
      return HttpResponse.json({ data: { files, replaced, written: true } })
    }),
  ]
}
