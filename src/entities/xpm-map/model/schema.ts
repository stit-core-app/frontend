import { z } from 'zod'
import { ChangeItemSchema } from '@/entities/change/@x/xpm-map'

// Карта процесса-опыта по схеме слоя КПО (map.schema.json скилла xpm-deep-dive, формат 4): только узлы и
// связи, без координат и цветов — раскладку строит холст. Связи между частями (дорожка узла, концы линии)
// схема не проверяет: это находки xpm.py check, холст пропускает битую ссылку.

const ID = /^[0-9A-Za-zА-Яа-яЁё][0-9A-Za-zА-Яа-яЁё._-]*$/
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const DATE = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/
const ADDRESS = /^[a-z]+:[a-z][a-z0-9-]*(:\S+)?$/
// Список — регулярным выражением, а не z.enum: noSecrets принимает слово «управляющее» в строке за ключ.
const EVENT_ROLE = /^(?:старт|веха|управляющее|зарубка|внешний сигнал)$/
// Те же назначения по порядку нотации — пункты выбора в панели.
export const EVENT_ROLES: readonly string[] = EVENT_ROLE.source
  .replace(/^\^\(\?:|\)\$$/g, '')
  .split('|')

const Text = z.string().min(1, { message: 'Пустой текст' })
const Id = z
  .string()
  .regex(ID, { message: 'Id — буквы и цифры, затем ещё точка, дефис и подчёркивание' })
const Slug = z.string().regex(SLUG, { message: 'Slug — латиница в нижнем регистре и дефисы' })
const Texts = z.array(Text)

const ClaimSchema = z.object({
  state: z.enum(['допущение', 'подтверждено']),
  by: Text,
  at: z.string().regex(DATE, { message: 'Дата — ГГГГ-ММ-ДД' }),
  origin: z.enum(['слова', 'материал', 'эксперт', 'агент']),
})

const RefSchema = z.object({
  ref: z.string().regex(ADDRESS, { message: 'Адрес — <слой>:<вид>:<slug>' }),
  rel: z.enum([
    'источник',
    'раскрывает',
    'соответствует',
    'служит',
    'проверяет',
    'воплощает',
    'возвращает',
  ]),
  why: z.string().optional(),
  claim: ClaimSchema.optional(),
})

const Refs = z.array(RefSchema)
const MeansStatus = z.enum(['есть', 'строим', 'кандидат'])
const Form = z.enum(['человек', 'машина'])

const PassportSchema = z.object({
  name: Text,
  system: Text.optional(),
  purpose: Text.optional(),
  position: Text.optional(),
  modality: z.enum(['как есть', 'как будет', 'гибрид']),
  pair: Slug.optional(),
  perspective: z.enum(['путь героя', 'конвейер ценности', 'временной цикл']).optional(),
  boundary: z.object({ start: Text.optional(), end: Text.optional() }).optional(),
  status: z.enum(['draft', 'stable']),
  authors: Texts.optional(),
  context: z.string().optional(),
  refs: Refs.optional(),
})

const LaneSchema = z.object({
  id: Id,
  name: Text,
  kind: z.enum(['актор', 'агент']),
  form: Form.optional(),
  external: z.boolean().optional(),
  refs: Refs.optional(),
  note: z.string().optional(),
  rows: z
    .array(z.object({ id: Id, name: z.string().optional(), channel: Id.optional() }))
    .optional(),
})

const StageSchema = z.object({ id: Id, name: Text, from: Id })

const ChannelSchema = z.object({
  id: Id,
  name: Text,
  refs: Refs.optional(),
  note: z.string().optional(),
})

const ItemSchema = z.union([
  Text,
  z.object({
    text: Text,
    nature: z.enum(['данные', 'вещь']).optional(),
    channel: Id.optional(),
  }),
])

const RemedySchema = z.union([Text, z.object({ text: Text, status: MeansStatus })])

const ParticipantSchema = z.union([
  Text,
  z.object({ name: Text, form: Form.optional(), refs: Refs.optional() }),
])

const TableSchema = z.object({
  columns: Texts,
  rows: z.array(
    z.object({ cells: Texts, to: Id.optional(), label: Text.optional(), verdict: Text.optional() }),
  ),
})

// Поля, которых у вида узла не бывает (allOf схемы слоя).
const FORBIDDEN = {
  point: ['role', 'source', 'code', 'attach'],
  trigger: ['role', 'attach', 'optional', 'condition', 'control', 'joint'],
  event: ['table', 'optional', 'condition', 'control', 'joint'],
} as const

// Поля строки таблицы, которых у вида узла не бывает: ветку и её подпись ведёт строка триггера, итог держит
// строка точки.
const ROW_FORBIDDEN = {
  point: ['to', 'label'],
  trigger: ['verdict'],
  event: [],
} as const

const NodeFields = z.object({
  id: Id,
  type: z.enum(['point', 'trigger', 'event']),
  lane: Id,
  row: Id.optional(),
  name: Text,
  note: z.string().optional(),
  at: z.int().min(0).optional(),
  edge: z.enum(['начало', 'продолжение']).optional(),
  control: z.enum(['под контролем', 'вне контроля']).optional(),
  control_reason: z.string().optional(),
  optional: z.boolean().optional(),
  condition: z.string().optional(),
  joint: z.array(ParticipantSchema).optional(),
  wip: z.boolean().optional(),
  basis: z.enum(['решение', 'изменение', 'контакт']).optional(),
  channels: z.array(Id).optional(),
  in: z.array(ItemSchema).optional(),
  out: z.array(ItemSchema).optional(),
  actions: Texts.optional(),
  barriers: z
    .array(
      z.object({
        text: Text,
        remedies: z.array(RemedySchema).optional(),
        basis: z.enum(['исследование', 'гипотеза', 'допущение']).optional(),
      }),
    )
    .optional(),
  means: z.array(z.object({ text: Text, status: MeansStatus, channel: Id.optional() })).optional(),
  ideas: Texts.optional(),
  insights: Texts.optional(),
  thoughts: Texts.optional(),
  feelings: Texts.optional(),
  sections: z.record(z.string(), Texts).optional(),
  map: Slug.optional(),
  refs: Refs.optional(),
  table: TableSchema.optional(),
  role: z.string().regex(EVENT_ROLE, { message: 'Назначения события нет в списке' }).optional(),
  source: z.string().optional(),
  code: z.string().optional(),
  attach: Id.optional(),
})

const NodeSchema = NodeFields.superRefine((node, ctx) => {
  for (const key of FORBIDDEN[node.type]) {
    if (node[key] !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: `Поле ${key} не бывает у узла ${node.type}`,
      })
    }
  }
  const rowKeys = ROW_FORBIDDEN[node.type]
  node.table?.rows.forEach((row, i) => {
    for (const rowKey of rowKeys) {
      if (row[rowKey] !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['table', 'rows', i, rowKey],
          message: `Строка таблицы ${node.type} не держит поле ${rowKey}`,
        })
      }
    }
  })
})

const LinkSchema = z.object({
  from: Id,
  to: Id,
  type: z.enum(['ток', 'взаимодействие']),
  style: z.enum(['сплошная', 'штриховая']).optional(),
  back: z.boolean().optional(),
  direction: z.enum(['направленное', 'синхронное']).optional(),
  label: z.string().optional(),
  channel: Id.optional(),
  delay: z.object({ time: z.string().optional(), reason: z.string().optional() }).optional(),
})

export const XpmZoneSchema = z.object({
  id: Id,
  kind: z.enum(['серая зона', 'белое пятно']),
  from: Id,
  to: Id,
  lanes: z.array(Id).optional(),
  note: z.string().optional(),
})

const CorridorSchema = z.object({
  id: Id,
  from: Id,
  to: Id.optional(),
  event: Id,
  note: z.string().optional(),
})

export const XpmMapSchema = z.object({
  xpm: z.literal(4, { message: 'Версия формата карты — 4' }),
  map: PassportSchema,
  lanes: z.array(LaneSchema).min(1, { message: 'У карты нет дорожек' }),
  stages: z.array(StageSchema).optional(),
  channels: z.array(ChannelSchema).optional(),
  nodes: z.array(NodeSchema),
  links: z.array(LinkSchema).optional(),
  zones: z.array(XpmZoneSchema).optional(),
  corridors: z.array(CorridorSchema).optional(),
  legend: z.array(z.object({ sign: Text, meaning: Text })).optional(),
})

// Пустой список бэкенд отдаёт как null.
const list = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .nullable()
    .transform((items) => items ?? [])

// Правка, которая ждёт разбора: номер в журнале карты, кто и когда, адреса элементов, которых она касается, и сами
// элементы с местами на карте сейчас — у столкновения по ним выбор показывает «Было», «Действующую» и «Пришедшую».
const PendingSchema = z.object({
  n: z.number().int().min(1),
  action: z.string(),
  by: z.string(),
  at: z.string(),
  state: z.enum(['допущение', 'столкновение']),
  refs: list(z.string()),
  // Бэкенд без столкновений элементов не отдаёт.
  items: z
    .array(ChangeItemSchema)
    .nullish()
    .transform((items) => items ?? []),
})

// Ответ API карты (getMap, в конверте data): папка карты, файл слоя в JSON — content, версия карты, правки, которые
// ждут разбора, занятые элементы и доступ к папке.
export const XpmMapResponseSchema = z.object({
  data: z.object({
    map: Slug,
    name: Text,
    status: z.enum(['draft', 'stable']),
    version: z.number().int().min(0),
    content: XpmMapSchema,
    pending: list(PendingSchema),
    locked: list(z.string()),
    folder: z.object({
      access: z.enum(['editable', 'read-only']),
      read_only_reason: z.string().optional(),
      sync: z.enum(['ok', 'behind', 'changed', 'missing']),
      // Пишет ли кабинет файлы карты на этом устройстве: closed — папка закрыта для записи, правки ждут в кабинете;
      // unavailable — файлов нет, карту только смотрят.
      files_write: z.enum(['open', 'closed', 'unavailable']).optional(),
      // Последняя загрузка карты из файлов: с её отметкой уходит правка — другая отметка у сервера значит, что вид
      // устарел. Загрузки не было — поля нет.
      loaded: z.object({ at: z.iso.datetime({ offset: true }), by: z.string() }).optional(),
    }),
    // Ветки комментариев карты: сколько открытых и когда менялась любая из них (веток нет — null). Версию карты они
    // не двигают — сменилось время, кабинет перечитывает ветки.
    comments: z
      .object({ open: z.number().int().min(0), changed_at: z.string().nullable() })
      .optional(),
  }),
})

export type XpmMap = z.infer<typeof XpmMapSchema>
export type XpmMapResponse = z.infer<typeof XpmMapResponseSchema>['data']
export type XpmNode = XpmMap['nodes'][number]
export type XpmLane = XpmMap['lanes'][number]
export type XpmLink = NonNullable<XpmMap['links']>[number]
export type XpmZone = NonNullable<XpmMap['zones']>[number]
export type XpmCorridor = NonNullable<XpmMap['corridors']>[number]

// Части карты по отдельности: правка ложится на карту до ответа сервера по той же схеме, что и вся карта.
export { LaneSchema as XpmLaneSchema, LinkSchema as XpmLinkSchema, NodeSchema as XpmNodeSchema }
