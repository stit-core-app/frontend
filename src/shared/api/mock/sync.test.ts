import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const mapPath = (map = 'zapis-k-vrachu', org = 'clinic') => `/api/projects/${idOf(org)}/maps/${map}`

const post = (path: string, body: unknown) =>
  fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

// Ответ ручки — в форме бэкенда: тест читает его своей схемой, без приведения к типу.
const Files = z.array(z.object({ name: z.string(), sha256: z.string() }))
const Load = z.object({
  data: z.object({
    case: z.string(),
    files: Files,
    transfer: z.array(z.looseObject({ ref: z.string() })),
    loaded: z.object({ by: z.string(), at: z.string() }).optional(),
  }),
})
const Overwrite = z.object({
  data: z.object({
    files: z.array(z.object({ name: z.string(), sha256: z.string(), state: z.string() })),
    replaced: z.array(z.string()),
    written: z.boolean(),
  }),
})
const Problem = z.object({ code: z.string() })
const Sync = z.object({ data: z.object({ sync: z.string() }) })
const Content = z.object({
  data: z.object({
    version: z.number(),
    content: z.object({ nodes: z.array(z.object({ name: z.string() })) }),
  }),
})

const load = async (body: unknown, map?: string) => {
  const response = await post(`${mapPath(map)}/load`, body)
  return { status: response.status, json: (await response.json()) as unknown }
}
const overwrite = async (body: unknown, map?: string) => {
  const response = await post(`${mapPath(map)}/overwrite`, body)
  return { status: response.status, json: (await response.json()) as unknown }
}
const syncOf = async () => Sync.parse(await (await fetch(`${mapPath()}/files`)).json()).data.sync
const mapOf = async () => Content.parse(await (await fetch(mapPath())).json()).data

describe('loadMapFolder', () => {
  it('файлы в ладу с кабинетом — переносить нечего, подтверждение ничего не меняет', async () => {
    const preview = Load.parse((await load({ mode: 'preview' })).json).data
    expect(preview).toMatchObject({ case: 'unchanged', transfer: [] })
    expect(preview.files.map(({ name }) => name)).toEqual([
      'docs/xpm/zapis-k-vrachu/map.yaml',
      'docs/xpm/zapis-k-vrachu/map.changes.yaml',
    ])

    const before = await mapOf()
    const confirm = await load({ mode: 'confirm', seen_files: preview.files })
    expect(Load.parse(confirm.json).data).not.toHaveProperty('loaded')
    expect((await mapOf()).version).toBe(before.version)
  })

  it('stale: показ — разница, подтверждение по показу переносит её одной правкой, файлы снова в ладу', async () => {
    setScenario('stale')
    const before = await mapOf()
    const preview = Load.parse((await load({ mode: 'preview' })).json).data
    expect(preview).toMatchObject({
      case: 'load-or-overwrite',
      transfer: [
        {
          ref: 'xpm:event:zapis-k-vrachu/С1',
          field: 'name',
          before: 'Появились симптомы',
          after: 'Появились симптомы — по файлам',
        },
      ],
    })

    const confirm = await load({ mode: 'confirm', seen_files: preview.files })
    expect(confirm.status).toBe(200)
    expect(Load.parse(confirm.json).data.loaded).toMatchObject({ by: 'Аналитик проекта' })
    const after = await mapOf()
    expect(after.version).toBe(before.version + 1)
    expect(after.content.nodes[0]?.name).toBe('Появились симптомы — по файлам')
    expect(await syncOf()).toBe('ok')
    expect(Load.parse((await load({ mode: 'preview' })).json).data.case).toBe('unchanged')
  })

  it('stale: файлы изменились после показа — 409 EXCHANGE_LOAD_PREVIEW_STALE, кабинет прежний', async () => {
    setScenario('stale')
    const refused = await load({ mode: 'confirm', seen_files: [] })
    expect(refused.status).toBe(409)
    expect(Problem.parse(refused.json).code).toBe('EXCHANGE_LOAD_PREVIEW_STALE')
    expect(await syncOf()).toBe('changed')
  })

  it('у карты без узлов переносить нечего, подтверждение сводит файлы', async () => {
    setScenario('stale')
    const empty = {
      xpm: 4,
      map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
      lanes: [],
      nodes: [],
    }
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { content: JSON.stringify(empty) },
    })
    const preview = Load.parse((await load({ mode: 'preview' })).json).data
    expect(preview.transfer).toEqual([])
    expect((await load({ mode: 'confirm', seen_files: preview.files })).status).toBe(200)
    const row = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
    expect(JSON.parse(row?.content ?? '')).toEqual(empty)
    expect(await syncOf()).toBe('ok')
  })
})

describe('overwriteMapFiles', () => {
  it('файлы в ладу — перезаписывать нечего: файлы те же, заменённых нет', async () => {
    const preview = Overwrite.parse((await overwrite({ mode: 'preview' })).json).data
    expect(preview).toMatchObject({ replaced: [], written: false })
    expect(preview.files.map(({ state }) => state)).toEqual(['same', 'same'])
  })

  it('stale: показ — что заменится, подтверждение по показу пишет файлы, они снова в ладу', async () => {
    setScenario('stale')
    const preview = Overwrite.parse((await overwrite({ mode: 'preview' })).json).data
    expect(preview).toMatchObject({
      replaced: ['docs/xpm/zapis-k-vrachu/map.yaml'],
      written: false,
    })
    expect(preview.files.map(({ state }) => state)).toEqual(['replace', 'same'])

    const seen = preview.files.map(({ name, sha256 }) => ({ name, sha256 }))
    const confirm = await overwrite({ mode: 'confirm', seen_files: seen })
    expect(Overwrite.parse(confirm.json).data.written).toBe(true)
    expect(await syncOf()).toBe('ok')
  })

  it('файлы изменились после показа — 409 EXCHANGE_OVERWRITE_PREVIEW_STALE, файлы прежние', async () => {
    setScenario('stale')
    const refused = await overwrite({ mode: 'confirm' })
    expect(refused.status).toBe(409)
    expect(Problem.parse(refused.json).code).toBe('EXCHANGE_OVERWRITE_PREVIEW_STALE')
    expect(await syncOf()).toBe('changed')
  })

  it('карта только для чтения — 409 EXCHANGE_MAP_READ_ONLY', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { readOnly: true } })
    const refused = await overwrite({ mode: 'preview' })
    expect(refused.status).toBe(409)
    expect(Problem.parse(refused.json).code).toBe('EXCHANGE_MAP_READ_ONLY')
  })
})

describe.each([
  ['loadMapFolder', 'load', load],
  ['overwriteMapFiles', 'overwrite', overwrite],
])('%s: отказы', (_, path, call) => {
  it('карты нет — 404 EXCHANGE_MAP_NOT_FOUND; тело не по контракту — 422', async () => {
    const missing = await call({ mode: 'preview' }, 'net-takoj')
    expect(missing.status).toBe(404)
    expect(Problem.parse(missing.json).code).toBe('EXCHANGE_MAP_NOT_FOUND')

    const invalid = await call({ mode: 'show' })
    expect(invalid.status).toBe(422)
    expect(Problem.parse(invalid.json).code).toBe('VALIDATION_FAILED')
  })

  it('тело не JSON — 422; без входа — 401', async () => {
    const response = await fetch(`${mapPath()}/${path}`, { method: 'POST', body: 'не JSON' })
    expect(response.status).toBe(422)

    setScenario('populated', { signedIn: false })
    expect((await call({ mode: 'preview' })).status).toBe(401)
  })
})
