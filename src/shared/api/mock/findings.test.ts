import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const LOAD = '2026-11-29T10:00:00Z'
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const FINDINGS = (map = 'zapis-k-vrachu', org = 'clinic') =>
  `/api/projects/${idOf(org)}/maps/${map}/findings`

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  })

const FindingSchema = z.looseObject({
  code: z.string(),
  ref: z.string(),
  field: z.string().optional(),
  state: z.string(),
  decided: z.object({ by: z.string(), at: z.string(), why: z.string().optional() }).optional(),
})
const ListSchema = z.object({
  data: z.object({
    open: z.number(),
    check: z.object({ checked_at: z.string(), revision: z.number() }).optional(),
    audits: z.array(z.object({ audit: z.string(), lens: z.string(), at: z.string() })),
    findings: z.array(FindingSchema),
  }),
})
const OneSchema = z.object({ data: FindingSchema })
const CodeSchema = z.object({ code: z.string() })

const list = async (map?: string) =>
  ListSchema.parse(await (await send('GET', FINDINGS(map))).json()).data
const code = async (response: Response) => CodeSchema.parse(await response.json()).code

const W12 = { code: 'XPM-W12', ref: 'xpm:point:zapis-k-vrachu/8', field: null }
const answer = (body: Record<string, unknown>) =>
  send('POST', `${FINDINGS()}/answer`, { ...W12, answer: 'править', seen_load: LOAD, ...body })

describe('находки карты в моке', () => {
  it('список: сначала без ответа — по тяжести, проверка раньше аудита, — потом решённые', async () => {
    const data = await list()

    expect(data.open).toBe(4)
    expect(data.check).toEqual({ checked_at: '2026-12-03T01:41:07Z', revision: 12 })
    expect(data.audits.map(({ lens }) => lens)).toEqual(['point-cut', 'barriers'])
    expect(data.findings.map(({ code, state }) => `${code} ${state}`)).toEqual([
      'XPM-E07 открыта',
      'XPM-W12 открыта',
      'XPM-A12 открыта',
      'CTX-L02 открыта',
      'XPM-A05 принята',
    ])
  })

  it('у карты без находок — проверку и аудит ещё не запускали: поля check нет', async () => {
    expect(await (await send('GET', FINDINGS('dozvon-v-kliniku'))).json()).toEqual({
      data: { open: 0, audits: [], findings: [] },
    })
  })

  it('ответ ложится на находку с подписью и временем; «открыта» снимает решение', async () => {
    const response = await answer({})
    expect(response.status).toBe(200)
    const made = OneSchema.parse(await response.json()).data
    expect(made).toMatchObject({ code: 'XPM-W12', state: 'править', decided: { by: 'Я' } })
    expect(made.decided?.why).toBeUndefined()
    expect((await list()).open).toBe(3)

    const accepted = await answer({ answer: 'принята', why: '  Так задумано  ' })
    expect(OneSchema.parse(await accepted.json()).data.decided?.why).toBe('Так задумано')

    const undone = OneSchema.parse(await (await answer({ answer: 'открыта' })).json()).data
    expect(undone.state).toBe('открыта')
    expect(undone.decided).toBeUndefined()
    expect((await list()).open).toBe(4)
  })

  it('находка с полем отвечается по ключу вместе с полем', async () => {
    const key = { code: 'XPM-A12', ref: 'xpm:point:zapis-k-vrachu/3' }
    expect(await code(await answer({ ...key, field: null }))).toBe('FINDING_NOT_FOUND')
    expect((await answer({ ...key, field: 'name' })).status).toBe(200)
  })

  it('отказы: ошибку и действие ответом не закрыть, «так задумано» и «ложная» — с причиной', async () => {
    const fix = await answer({ code: 'XPM-E07', ref: 'xpm:point:zapis-k-vrachu/14' })
    expect(fix.status).toBe(409)
    expect(await code(fix)).toBe('FINDING_ANSWER_NOT_ALLOWED')
    const act = await answer({ code: 'CTX-L02', ref: 'xpm:lane:zapis-k-vrachu/patient' })
    expect(await code(act)).toBe('FINDING_ANSWER_NOT_ALLOWED')

    const bare = await answer({ answer: 'ложная', why: '   ' })
    expect(bare.status).toBe(422)
    expect(await code(bare)).toBe('FINDING_WHY_REQUIRED')
    expect(await code(await answer({ answer: 'принята' }))).toBe('FINDING_WHY_REQUIRED')

    const gone = await answer({ code: 'XPM-X99' })
    expect(gone.status).toBe(404)
    expect(await code(gone)).toBe('FINDING_NOT_FOUND')
  })

  it('ответ не по форме — 422', async () => {
    expect(await code(await answer({ answer: 'решена' }))).toBe('FINDING_INVALID')
    expect(await code(await answer({ extra: true }))).toBe('FINDING_INVALID')
    expect(await code(await send('POST', `${FINDINGS()}/answer`, 'не JSON'))).toBe(
      'FINDING_INVALID',
    )
  })

  it('ворота записи: устаревший вид, карта только для чтения, архивный проект', async () => {
    expect(await code(await answer({ seen_load: '2026-12-01T00:00:00Z' }))).toBe(
      'EXCHANGE_MAP_VIEW_STALE',
    )
    expect(await code(await answer({ seen_load: null }))).toBe('EXCHANGE_MAP_VIEW_STALE')

    setScenario('read-only')
    expect(await code(await answer({}))).toBe('EXCHANGE_MAP_READ_ONLY')
    expect((await list()).findings).toHaveLength(5)

    setScenario('archived-deleted')
    expect(await code(await answer({}))).toBe('EXCHANGE_MAP_READ_ONLY')
  })

  it('без входа — 401; нет проекта или карты — 404', async () => {
    expect((await send('GET', FINDINGS('net-takoj'))).status).toBe(404)
    expect((await send('GET', '/api/projects/nobody/maps/zapis-k-vrachu/findings')).status).toBe(
      404,
    )
    expect(
      (await send('POST', '/api/projects/nobody/maps/zapis-k-vrachu/findings/answer', {})).status,
    ).toBe(404)
    setScenario('populated', { signedIn: false })
    expect((await send('GET', FINDINGS())).status).toBe(401)
    expect((await send('POST', `${FINDINGS()}/answer`, {})).status).toBe(401)
  })
})
