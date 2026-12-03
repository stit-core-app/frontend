import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'
import { toMarkdown, toYaml } from './handlers/files'

setupMockApi('populated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const get = (path: string) => fetch(`/api${path}`)
const files = (org: string, map: string) => `/projects/${idOf(org)}/maps/${map}/files`

// Ответ ручки — в форме бэкенда: тест читает его своей схемой, без приведения к типу.
const File = z.object({
  name: z.string(),
  path: z.string(),
  role: z.string(),
  writer: z.string(),
  exists: z.boolean(),
  size: z.number().nullable(),
  modified_at: z.string().nullable(),
  state: z.string(),
})
const List = z.object({
  data: z.object({
    map: z.string(),
    name: z.string(),
    root: z.string().optional(),
    sync: z.string(),
    files_write: z.string(),
    written_at: z.string().optional(),
    loaded: z.object({ by: z.string(), at: z.string() }).optional(),
    groups: z.array(z.object({ id: z.string(), files: z.array(File) })),
  }),
})
const Text = z.object({
  data: File.omit({ exists: true, role: true, writer: true }).extend({
    sha256: z.string(),
    text: z.string(),
  }),
})
const Problem = z.object({ code: z.string(), detail: z.string().optional() })

const listOf = async (path: string) => List.parse(await (await get(path)).json()).data
const textOf = async (path: string) => Text.parse(await (await get(path)).json()).data
const problemOf = async (response: Response) => Problem.parse(await response.json())
const rows = (list: Awaited<ReturnType<typeof listOf>>, at: number) =>
  list.groups[at]?.files.map(({ name, writer, exists, state }) => [name, writer, exists, state])

describe('listMapFiles', () => {
  it('запись файлов на устройстве — из папки карты, как у getMap', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { filesWrite: 'unavailable' },
    })

    expect(await listOf(files('clinic', 'zapis-k-vrachu'))).toMatchObject({
      files_write: 'unavailable',
    })
  })

  it('папки карты и подготовок: пути от корня форка, корень, кто пишет, есть ли файл и его состояние', async () => {
    // Корень — у проекта заказчика: «Сеть клиник» по описи встроенная, здесь она — проект заказчика.
    db.project.update({ where: { org: { equals: 'clinic' } }, data: { origin: 'connected' } })
    const list = await listOf(files('clinic', 'zapis-k-vrachu'))

    expect(list).toMatchObject({
      map: 'zapis-k-vrachu',
      name: 'Запись к врачу',
      root: '/home/user/strategy',
      sync: 'ok',
      files_write: 'open',
      written_at: '2026-11-30T18:40:00Z',
      loaded: { by: 'агент', at: '2026-11-29T10:00:00Z' },
    })
    expect(list.groups.map(({ id }) => id)).toEqual(['map', 'prep'])
    expect(rows(list, 0)).toEqual([
      ['map.yaml', 'app', true, 'written'],
      ['map.md', 'app-build', true, 'unchecked'],
      ['map.comments.yaml', 'agent', false, 'missing'],
      ['map.changes.yaml', 'app', true, 'written'],
      ['map.marks.yaml', 'agent', false, 'missing'],
      ['map.findings.yaml', 'findings', false, 'missing'],
    ])
    const [yaml, , comments] = list.groups[0]?.files ?? []
    expect(yaml).toMatchObject({
      path: 'docs/xpm/zapis-k-vrachu/map.yaml',
      role: 'map',
      modified_at: '2026-11-30T18:40:00Z',
    })
    expect(yaml?.size).toBeGreaterThan(1000)
    expect(comments).toMatchObject({ size: null, modified_at: null })
    expect(rows(list, 1)).toEqual([
      ['prep.yaml', 'agent', true, 'outside'],
      ['transcripts.yaml', 'agent', false, 'missing'],
    ])
    expect(list.groups[1]?.files[0]).toMatchObject({
      path: '.claude/skills/entrypoint/state/xpm/zapis-k-vrachu/prep.yaml',
      modified_at: '2026-12-01T09:30:00Z',
    })
  })

  it('карта без правок: записи не было, журнала и подготовки нет; у встроенного проекта нет корня', async () => {
    const own = await listOf(files('clinic', 'zabor-biomateriala'))
    expect(own).not.toHaveProperty('written_at')
    expect(own.groups[0]?.files[0]).toMatchObject({ modified_at: '2026-11-29T10:00:00Z' })
    expect(own.groups[0]?.files[3]).toMatchObject({ name: 'map.changes.yaml', exists: false })
    expect(own.groups[1]?.files[0]).toMatchObject({ name: 'prep.yaml', exists: false })

    const builtin = db.project.findFirst({ where: { origin: { equals: 'builtin' } } })
    const map = db.map.findFirst({ where: { projectId: { equals: builtin?.id ?? '' } } })
    const guide = await listOf(`/projects/${builtin?.id}/maps/${map?.map}/files`)
    expect(guide).not.toHaveProperty('root')
    expect(guide).toHaveProperty('loaded')
  })

  it('карту не загружали из файлов — поля loaded нет', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { loadedAt: null } })
    expect(await listOf(files('clinic', 'zapis-k-vrachu'))).not.toHaveProperty('loaded')
  })

  it('stale: файлы изменили в обход кабинета — у папки changed, у карты changed', async () => {
    setScenario('stale')
    const list = await listOf(files('clinic', 'zapis-k-vrachu'))
    expect(list.sync).toBe('changed')
    expect(list.groups[0]?.files[0]).toMatchObject({ name: 'map.yaml', state: 'changed' })
    expect(list.groups[0]?.files[1]).toMatchObject({ name: 'map.md', state: 'unchecked' })
  })

  it('без входа — 401, карты нет — 404 EXCHANGE_MAP_NOT_FOUND', async () => {
    const missing = await get(files('clinic', 'net-takoj'))
    expect(missing.status).toBe(404)
    expect(await problemOf(missing)).toMatchObject({ code: 'EXCHANGE_MAP_NOT_FOUND' })

    setScenario('populated', { signedIn: false })
    expect((await get(files('clinic', 'zapis-k-vrachu'))).status).toBe(401)
  })
})

describe('getMapFile', () => {
  it('файл текстом: карта — YAML из базы, её текст — Markdown; размер — байты UTF-8', async () => {
    const yaml = await textOf(`${files('clinic', 'zapis-k-vrachu')}/map.yaml`)
    expect(yaml).toMatchObject({
      name: 'map.yaml',
      path: 'docs/xpm/zapis-k-vrachu/map.yaml',
      state: 'written',
    })
    expect(yaml.text).toMatch(/^xpm: 4\nmap:\n {2}name: Запись к врачу\n/)
    expect(yaml.size).toBe(new TextEncoder().encode(yaml.text).length)
    expect(yaml.sha256).toMatch(/^[0-9a-f]{64}$/)

    const md = await textOf(`${files('clinic', 'zapis-k-vrachu')}/map.md`)
    expect(md.text).toMatch(/^# Запись к врачу\n\nМодальность: как есть\.\n/)
    expect(md.text).toContain('| С1 | Появились симптомы | Пациент |')

    const prep = await textOf(`${files('clinic', 'zapis-k-vrachu')}/prep.yaml`)
    expect(prep.state).toBe('outside')
    expect(prep.text).toContain('questions:\n  - Сколько звонков теряется до ответа?\n')

    const changes = await textOf(`${files('clinic', 'zapis-k-vrachu')}/map.changes.yaml`)
    expect(changes.text).toContain('  - n: 1\n    action: изменить\n')
  })

  it('имени нет в наборе или файла нет на диске — 404 EXCHANGE_FILE_NOT_FOUND', async () => {
    for (const name of ['secret.yaml', 'map.marks.yaml']) {
      const response = await get(`${files('clinic', 'zapis-k-vrachu')}/${name}`)
      expect(response.status).toBe(404)
      expect(await problemOf(response)).toMatchObject({ code: 'EXCHANGE_FILE_NOT_FOUND' })
    }
    const map = await get(`${files('clinic', 'net-takoj')}/map.yaml`)
    expect(await problemOf(map)).toMatchObject({ code: 'EXCHANGE_MAP_NOT_FOUND' })
  })

  it('partial-failure: текст карты кабинет не показывает — в дереве он есть без размера, на просмотр — 422', async () => {
    setScenario('partial-failure')
    const list = await listOf(files('clinic', 'zapis-k-vrachu'))
    expect(list.sync).toBe('ok')
    expect(list.groups[0]?.files[1]).toMatchObject({
      name: 'map.md',
      exists: true,
      size: null,
      modified_at: null,
      state: 'unreadable',
    })
    const response = await get(`${files('clinic', 'zapis-k-vrachu')}/map.md`)
    expect(response.status).toBe(422)
    expect(await problemOf(response)).toEqual({
      code: 'EXCHANGE_UNREADABLE_FILE',
      detail: 'Файл больше 4 МиБ, текстом его не показать.',
    })
    expect((await get(`${files('clinic', 'zapis-k-vrachu')}/map.yaml`)).status).toBe(200)
  })

  it('без входа — 401', async () => {
    setScenario('populated', { signedIn: false })
    expect((await get(`${files('clinic', 'zapis-k-vrachu')}/map.md`)).status).toBe(401)
  })
})

describe('toYaml', () => {
  it('кавычки — только там, где YAML их требует; пустые списки и объекты — в строке', () => {
    expect(
      toYaml({
        id: '1',
        plain: 'текст с пробелом',
        colon: 'ключ: значение',
        hash: 'a #b',
        lead: '- пункт',
        word: 'yes',
        empty: '',
        lines: 'раз\nдва',
        tail: 'конец ',
        count: 3,
        flag: false,
        none: null,
        list: [],
        object: {},
        rows: [[1, 2], [], { a: 1, b: { c: 'd' } }, {}],
      }),
    ).toBe(
      [
        'id: "1"',
        'plain: текст с пробелом',
        'colon: "ключ: значение"',
        'hash: "a #b"',
        'lead: "- пункт"',
        'word: "yes"',
        'empty: ""',
        'lines: "раз\\nдва"',
        'tail: "конец "',
        'count: 3',
        'flag: false',
        'none: null',
        'list: []',
        'object: {}',
        'rows:',
        '  - - 1',
        '    - 2',
        '  - []',
        '  - a: 1',
        '    b:',
        '      c: d',
        '  - {}',
        '',
      ].join('\n'),
    )
  })
})

describe('toMarkdown', () => {
  it('узел без имени и дорожки — прочерком; модальности нет — «как есть»', () => {
    expect(
      toMarkdown({
        map: { name: 'Новая' },
        lanes: [{ id: 'a', name: 'Участник' }],
        nodes: [
          { id: '1', type: 'point' },
          { id: '2', type: 'point', lane: 'b', name: 'Шаг' },
        ],
      }),
    ).toBe(
      [
        '# Новая',
        '',
        'Модальность: как есть.',
        '',
        '## Дорожки',
        '',
        '- Участник',
        '',
        '## Узлы',
        '',
        '| Номер | Узел | Дорожка |',
        '|---|---|---|',
        '| 1 | — | — |',
        '| 2 | Шаг | — |',
        '',
      ].join('\n'),
    )
  })
})
