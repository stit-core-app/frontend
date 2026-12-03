import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import { FINDING_SEEDS, type SeedFinding, type SeedFindings } from '../seeds/findings'
import { mapOf } from './maps'
import { notFound, problem, signedIn, unauthorized } from './session'

const GROUP = { открыта: 0, править: 1, принята: 2, ложная: 2 } as const
const WEIGHT = { ошибка: 0, предупреждение: 1, подсказка: 2 } as const

// Порядок сервиса: «открыта», «править», потом решённые; внутри — по тяжести, проверка карты раньше аудита, дальше —
// порядок файла.
function ordered(findings: readonly SeedFinding[]): SeedFinding[] {
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort(
      (a, b) =>
        GROUP[a.finding.state] - GROUP[b.finding.state] ||
        WEIGHT[a.finding.severity] - WEIGHT[b.finding.severity] ||
        Number(a.finding.kind === 'audit') - Number(b.finding.kind === 'audit') ||
        a.index - b.index,
    )
    .map(({ finding }) => finding)
}

const AnswerBody = z.strictObject({
  code: z.string().min(1),
  ref: z.string().min(1),
  field: z.string().min(1).nullable().optional(),
  answer: z.enum(['открыта', 'править', 'принята', 'ложная']),
  why: z.string().optional(),
  seen_load: z.string().nullable(),
})

// Находки карт — как у бэкенда: список находок карты и ответ человека; первое обращение к карте берёт их из семян.
export function findingHandlers(db: DB) {
  const maps = new Map<string, SeedFindings>()
  const of = (row: { id: string; projectId: string; map: string }): SeedFindings => {
    const known = maps.get(row.id)
    if (known) return known
    const org = db.project.findFirst({ where: { id: { equals: row.projectId } } })?.org
    const seed = FINDING_SEEDS[`${org}/${row.map}`]
    const made: SeedFindings = seed
      ? structuredClone(seed)
      : // Карту не проверяли — поля check в ответе нет, как у сервера: null он для объекта не отдаёт.
        { audits: [], findings: [] }
    maps.set(row.id, made)
    return made
  }

  return [
    http.get('/api/projects/:id/maps/:map/findings', ({ params, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const row = mapOf(db, String(params.id), String(params.map))
      if (!row) return notFound()
      const { check, audits, findings } = of(row)
      return HttpResponse.json({
        data: {
          open: findings.filter(({ state }) => state === 'открыта').length,
          check,
          audits,
          findings: ordered(findings),
        },
      })
    }),

    http.post(
      '/api/projects/:id/maps/:map/findings/answer',
      async ({ params, request, cookies }) => {
        const user = signedIn(db, cookies)
        if (!user) return unauthorized()
        const project = db.project.findFirst({ where: { id: { equals: String(params.id) } } })
        const row = project ? mapOf(db, project.id, String(params.map)) : null
        if (!project || !row) return notFound()
        const body = AnswerBody.safeParse(await request.json().catch(() => null)).data
        if (!body) return problem(422, 'Refused', 'FINDING_INVALID', 'Ответ не по форме.')
        if (row.readOnly || project.state === 'archived') {
          return problem(
            409,
            'Refused',
            'EXCHANGE_MAP_READ_ONLY',
            'Карта открыта только для чтения.',
          )
        }
        if (body.seen_load !== row.loadedAt) {
          return problem(409, 'Refused', 'EXCHANGE_MAP_VIEW_STALE', 'Карту загрузили из файлов.')
        }
        const finding = of(row).findings.find(
          ({ code, ref, field }) =>
            code === body.code && ref === body.ref && (field ?? null) === (body.field ?? null),
        )
        if (!finding) return problem(404, 'Not Found', 'FINDING_NOT_FOUND', 'Такой находки нет.')
        if (finding.closing !== 'answer') {
          return problem(
            409,
            'Refused',
            'FINDING_ANSWER_NOT_ALLOWED',
            'Эту находку закрывает исправление.',
          )
        }
        const why = body.why?.trim() ?? ''
        if ((body.answer === 'принята' || body.answer === 'ложная') && why === '') {
          return problem(422, 'Refused', 'FINDING_WHY_REQUIRED', 'Напишите причину ответа.')
        }
        finding.state = body.answer
        if (body.answer === 'открыта') delete finding.decided
        else
          finding.decided = {
            by: user.name,
            at: new Date().toISOString(),
            ...(why !== '' && { why }),
          }
        return HttpResponse.json({ data: finding })
      },
    ),
  ]
}
