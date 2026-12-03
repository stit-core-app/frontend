import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import type { ScenarioName } from '../scenarios'
import { contentOf, type MapRow, mapOf } from './maps'
import { problem, signedIn, unauthorized } from './session'
import { filesChanged } from './sync'

// Файлы папки карты — как их видит бэкенд на диске форка: карта и её текст — из базы, журнал правок — когда правки
// были, подготовка — у «Записи к врачу». Комментариев, меток и находок в моке нет — их файлов нет на диске.
type Writer = 'app' | 'app-build' | 'findings' | 'agent'
type State = 'written' | 'behind' | 'changed' | 'missing' | 'outside' | 'unchecked' | 'unreadable'

const Json = z.record(z.string(), z.unknown())

interface Spec {
  group: 'map' | 'prep'
  name: string
  role: string
  writer: Writer
  text: (db: DB, map: MapRow) => string | null
}

const SPECS: readonly Spec[] = [
  {
    group: 'map',
    name: 'map.yaml',
    role: 'map',
    writer: 'app',
    text: (db, map) => toYaml(Json.parse(contentOf(db, map))),
  },
  {
    group: 'map',
    name: 'map.md',
    role: 'map-text',
    writer: 'app-build',
    text: (db, map) => toMarkdown(contentOf(db, map)),
  },
  { group: 'map', name: 'map.comments.yaml', role: 'comments', writer: 'agent', text: () => null },
  {
    group: 'map',
    name: 'map.changes.yaml',
    role: 'changes',
    writer: 'app',
    text: (_, map) => changesOf(map),
  },
  { group: 'map', name: 'map.marks.yaml', role: 'marks', writer: 'agent', text: () => null },
  {
    group: 'map',
    name: 'map.findings.yaml',
    role: 'findings',
    writer: 'findings',
    text: () => null,
  },
  {
    group: 'prep',
    name: 'prep.yaml',
    role: 'prep',
    writer: 'agent',
    text: (_, map) => prepOf(map),
  },
  {
    group: 'prep',
    name: 'transcripts.yaml',
    role: 'transcripts',
    writer: 'agent',
    text: () => null,
  },
]

const FOLDER = {
  map: (slug: string) => `docs/xpm/${slug}/`,
  prep: (slug: string) => `.claude/skills/entrypoint/state/xpm/${slug}/`,
}

// Корень форка, как его подключили; у встроенного проекта папка в данных кабинета — корня нет.
const ROOT = '/home/user/strategy'

const SEEDED_AT = '2026-11-29T10:00:00Z'
const PREPARED_AT = '2026-12-01T09:30:00Z'

// Время правки в моке — «ГГГГ-ММ-ДД ЧЧ:ММ» по UTC, у бэкенда — RFC 3339.
const writtenAt = (map: MapRow) =>
  map.lastChangeAt === null ? undefined : `${map.lastChangeAt.replace(' ', 'T')}:00Z`

const bytes = (text: string) => new TextEncoder().encode(text).length

// Состояние записи — в порядке бэкенда. У map.md отпечатка нет: сверить его не с чем.
function stateOf(spec: Spec, exists: boolean, scenario: ScenarioName, changed: boolean): State {
  if (!exists) return 'missing'
  // partial-failure: текст карты больше 4 MiB — в дереве он есть, а текстом его не показать.
  if (scenario === 'partial-failure' && spec.name === 'map.md') return 'unreadable'
  if (spec.name === 'map.md') return 'unchecked'
  if (changed && spec.name === 'map.yaml') return 'changed'
  return spec.writer === 'agent' ? 'outside' : 'written'
}

function fileOf(db: DB, map: MapRow, spec: Spec, scenario: ScenarioName) {
  const text = spec.text(db, map)
  const state = stateOf(spec, text !== null, scenario, filesChanged(db, scenario, map))
  const unreadable = state === 'unreadable'
  const modified =
    spec.group === 'prep' ? PREPARED_AT : (writtenAt(map) ?? map.loadedAt ?? SEEDED_AT)
  const file = {
    name: spec.name,
    path: `${FOLDER[spec.group](map.map)}${spec.name}`,
    role: spec.role,
    writer: spec.writer,
    exists: text !== null,
    size: text === null || unreadable ? null : bytes(text),
    modified_at: text === null || unreadable ? null : modified,
    state,
  }
  return { group: spec.group, file, text }
}

export function fileHandlers(db: DB, scenario: ScenarioName) {
  const mapAt = (project: unknown, slug: unknown) => mapOf(db, String(project), String(slug))
  const builtin = (map: MapRow) =>
    db.project.findFirst({ where: { id: { equals: map.projectId } } })?.origin === 'builtin'

  return [
    http.get('/api/projects/:id/maps/:map/files', ({ params, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapAt(params.id, params.map)
      if (!map) return problem(404, 'Not Found', 'EXCHANGE_MAP_NOT_FOUND')
      const files = SPECS.map((spec) => fileOf(db, map, spec, scenario))
      const written = writtenAt(map)
      return HttpResponse.json({
        data: {
          map: map.map,
          name: map.name,
          ...(!builtin(map) && { root: ROOT }),
          sync: filesChanged(db, scenario, map) ? 'changed' : 'ok',
          files_write: map.filesWrite,
          ...(written !== undefined && { written_at: written }),
          ...(map.loadedAt !== null && { loaded: { by: 'агент', at: map.loadedAt } }),
          groups: (['map', 'prep'] as const).map((id) => ({
            id,
            files: files.filter(({ group }) => group === id).map(({ file }) => file),
          })),
        },
      })
    }),

    http.get('/api/projects/:id/maps/:map/files/:name', ({ params, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapAt(params.id, params.map)
      if (!map) return problem(404, 'Not Found', 'EXCHANGE_MAP_NOT_FOUND')
      const spec = SPECS.find(({ name }) => name === params.name)
      const found = spec && fileOf(db, map, spec, scenario)
      if (!found || found.text === null) {
        return problem(404, 'Not Found', 'EXCHANGE_FILE_NOT_FOUND', 'Такого файла у карты нет.')
      }
      if (found.file.state === 'unreadable') {
        return problem(
          422,
          'Unprocessable Entity',
          'EXCHANGE_UNREADABLE_FILE',
          'Файл больше 4 МиБ, текстом его не показать.',
        )
      }
      const { name, path, size, modified_at, state } = found.file
      return HttpResponse.json({
        data: {
          name,
          path,
          size,
          modified_at,
          sha256: sha256Of(found.text),
          state,
          text: found.text,
        },
      })
    }),
  ]
}

// Отпечаток в моке — не sha256, а метка того же вида: кабинет его только показывает и не сверяет.
function sha256Of(text: string): string {
  let hash = 0
  for (let at = 0; at < text.length; at += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(at)) | 0
  return (hash >>> 0).toString(16).padStart(8, '0').repeat(8)
}

const Content = z.looseObject({
  map: z.looseObject({ name: z.string(), modality: z.string().optional() }),
  lanes: z.array(z.looseObject({ id: z.string(), name: z.string() })),
  nodes: z.array(
    z.looseObject({
      id: z.string(),
      type: z.string(),
      lane: z.string().optional(),
      name: z.string().optional(),
    }),
  ),
})

// map.md — текст карты для чтения, как его собирает утилита слоя: паспорт, дорожки и узлы таблицей.
export function toMarkdown(content: unknown): string {
  const { map, lanes, nodes } = Content.parse(content)
  const lane = new Map(lanes.map(({ id, name }) => [id, name]))
  return [
    `# ${map.name}`,
    '',
    `Модальность: ${map.modality ?? 'как есть'}.`,
    '',
    '## Дорожки',
    '',
    ...lanes.map(({ name }) => `- ${name}`),
    '',
    '## Узлы',
    '',
    '| Номер | Узел | Дорожка |',
    '|---|---|---|',
    ...nodes.map(
      ({ id, name, lane: at }) => `| ${id} | ${name ?? '—'} | ${lane.get(at ?? '') ?? '—'} |`,
    ),
    '',
  ].join('\n')
}

function changesOf(map: MapRow): string | null {
  if (map.lastChangeAt === null) return null
  return toYaml({
    changes: [{ n: 1, action: 'изменить', by: map.lastChangeBy, at: map.lastChangeAt }],
  })
}

function prepOf(map: MapRow): string | null {
  if (map.map !== 'zapis-k-vrachu') return null
  return toYaml({
    meeting: { topic: 'Запись к врачу: где теряем пациентов', at: '2026-12-03 11:00' },
    invited: ['Руководитель сети', 'Старший администратор колл-центра'],
    questions: ['Сколько звонков теряется до ответа?', 'Почему пациент не приходит на приём?'],
  })
}

const QUOTE =
  /^[\s\-?:,[\]{}#&*!|>'"%@`]|:\s|\s#|:$|\s$|^(?:true|false|null|~|yes|no|on|off)$|^[-+.]?\d/i

type Tree = unknown[] | Record<string, unknown>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Вложенное — непустой список или объект: он идёт строками ниже, пустой — значением в строке.
const nested = (value: unknown): value is Tree =>
  (Array.isArray(value) && value.length > 0) || (isRecord(value) && Object.keys(value).length > 0)

function scalar(value: unknown): string {
  if (Array.isArray(value)) return '[]'
  if (isRecord(value)) return '{}'
  if (typeof value !== 'string') return String(value)
  return value === '' || value.includes('\n') || QUOTE.test(value) ? JSON.stringify(value) : value
}

function yamlLines(value: Tree, pad: number): string[] {
  const at = ' '.repeat(pad)
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (!nested(item)) return [`${at}- ${scalar(item)}`]
      const [first = '', ...rest] = yamlLines(item, pad + 2)
      return [`${at}- ${first.trimStart()}`, ...rest]
    })
  }
  return Object.entries(value).flatMap(([key, item]) =>
    nested(item) ? [`${at}${key}:`, ...yamlLines(item, pad + 2)] : [`${at}${key}: ${scalar(item)}`],
  )
}

// map.yaml из JSON карты: порядок ключей — как в карте, строки в кавычках только там, где YAML их требует.
export function toYaml(value: Record<string, unknown>): string {
  return `${yamlLines(value, 0).join('\n')}\n`
}
