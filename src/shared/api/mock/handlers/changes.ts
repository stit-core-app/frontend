import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import {
  ADDRESS,
  type Content,
  ContentSchema,
  type Entry,
  entriesOf,
  type Item,
  isOpen,
  type Journal,
  LISTS,
  overlaps,
  Part,
  placedAfter,
  placedItems,
  takenOf,
  valueAt,
} from './journal'
import { contentOf, mapOf } from './maps'
import { notFound, problem, signedIn, unauthorized } from './session'

// Правка карты — как у бэкенда: действие над элементом по адресу, новое значение, версия и отметка загрузки, с
// которыми кабинет видел карту, и ключ запроса. Повтор с тем же ключом отвечает прежним итогом и карту второй раз не
// меняет. Тело не по схеме бэкенд отвергает проверкой запроса, до разбора правки.
const ChangeSchema = z.strictObject({
  action: z.enum(['add', 'edit', 'connect', 'move', 'remove', 'undo']),
  target: z.strictObject({ ref: z.string().min(1), field: z.string().min(1).optional() }),
  value: z.unknown(),
  expected_version: z.number().int().min(0),
  seen_load: z.iso.datetime({ offset: true }).nullable(),
  request_id: z.uuid(),
})

// Разбор неразобранной правки — столкновения или допущения агента — как у бэкенда: что выбрал человек, отметка
// загрузки, с которой он видел карту, и ключ запроса.
const DecisionSchema = z.strictObject({
  decision: z.enum(['confirm', 'reject']),
  seen_load: ChangeSchema.shape.seen_load,
  request_id: ChangeSchema.shape.request_id,
})

const Kind = z.enum(['point', 'trigger', 'event'])
type Kind = z.infer<typeof Kind>
const Fields = z.record(z.string(), z.unknown())
const Ends = z.looseObject({ from: z.string().min(1), to: z.string().min(1) })
// Место узла: дорожка, ряд и столбец; null — поле убрать, поля нет — оставить как есть.
const PlaceSchema = z.strictObject({
  lane: z.string().min(1).optional(),
  row: z.unknown().optional(),
  at: z.unknown().optional(),
})
const PLACE = ['lane', 'row', 'at'] as const

// Карта после правки — по схеме слоя: узлы и линии той формы, ссылки — на то, что в карте есть. Как у бэкенда, это
// судит разбор карты целиком после расчёта правки.
const ResultSchema = z.looseObject({
  nodes: z.array(
    z.looseObject({
      id: z.string().min(1),
      type: Kind,
      lane: z.string().min(1),
      name: z.string().min(1),
      row: z.string().min(1).optional(),
      at: z.number().int().min(0).optional(),
    }),
  ),
  links: z
    .array(
      z.looseObject({ from: z.string(), to: z.string(), type: z.enum(['ток', 'взаимодействие']) }),
    )
    .optional(),
})

type Change = z.infer<typeof ChangeSchema>

// Отказ правки — статус, код и причина словами, как у бэкенда.
class Refused extends Error {
  readonly status: number
  readonly code: string
  readonly detail: string

  constructor(status: number, code: string, detail: string) {
    super(code)
    this.status = status
    this.code = code
    this.detail = detail
  }
}

const REFUSALS = {
  readOnly: [
    409,
    'EXCHANGE_MAP_READ_ONLY',
    'Карта открыта только для чтения, правка в неё не записывается. Правьте карту, открытую для правки.',
  ],
  viewStale: [
    409,
    'EXCHANGE_MAP_VIEW_STALE',
    'Карту загрузили из файлов после того, как вы её открыли. Обновите карту и повторите правку.',
  ],
  stable: [
    409,
    'EXCHANGE_MAP_STABLE',
    'Карта устойчивая, её не правят. Верните карту в работу и повторите правку.',
  ],
  ahead: [
    409,
    'EXCHANGE_VERSION_AHEAD',
    'Версия карты в правке больше версии её журнала: такой карты не было. Обновите карту и повторите правку.',
  ],
  locked: [
    409,
    'EXCHANGE_ELEMENT_LOCKED',
    'Элемент — в неразобранной правке — столкновение или правка агента: его меняет только её разбор. Разберите её и повторите правку.',
  ],
  invalid: [
    422,
    'EXCHANGE_CHANGE_INVALID',
    'Правка не по виду действия: адрес не этой карты, поле id, вида узла или статуса карты, значение не той формы. Проверьте действие, адрес, поле и значение.',
  ],
  invalidResult: [
    422,
    'EXCHANGE_INVALID_RESULT',
    'После правки карта была бы не по схеме слоя: поле или значение не той формы. Проверьте значение по схеме карты и повторите правку.',
  ],
  notFound: [
    404,
    'EXCHANGE_ELEMENT_NOT_FOUND',
    'Элемента или поля правки в карте нет. Обновите карту и повторите правку.',
  ],
  broken: [
    422,
    'EXCHANGE_REFERENCE_BROKEN',
    'Правка рвёт ссылку внутри карты: на элемент ссылаются другие или новое ссылается на то, чего нет. Уберите ссылки и повторите правку.',
  ],
  linkExists: [
    422,
    'EXCHANGE_LINK_EXISTS',
    'Между этими узлами линия уже есть: между парой узлов линия одна. Измените ту линию или соедините другие узлы.',
  ],
  idTaken: [
    409,
    'EXCHANGE_ID_TAKEN',
    'Этот id уже есть в карте или был у удалённого элемента: id не переиспользуется. Выберите другой id.',
  ],
  nothing: [
    422,
    'EXCHANGE_NOTHING_CHANGED',
    'Правка ничего не меняет: значение то же или поля и так нет. Измените значение или не отправляйте правку.',
  ],
  undoUnavailable: [
    409,
    'EXCHANGE_UNDO_UNAVAILABLE',
    'Отменить можно только свою последнюю правку на этой карте. Обновите карту и отмените её.',
  ],
  elementChanged: [
    409,
    'EXCHANGE_ELEMENT_CHANGED',
    'Элемент изменили после вашей правки: отмена затёрла бы это изменение. Поправьте элемент новой правкой.',
  ],
  changeMissing: [
    404,
    'EXCHANGE_CHANGE_NOT_FOUND',
    'Правки с этим номером в журнале карты нет. Обновите карту и выберите правку среди неразобранных.',
  ],
  decided: [
    409,
    'EXCHANGE_CHANGE_DECIDED',
    'Правку уже разобрали. Обновите карту — разбор уже на ней.',
  ],
  notPending: [
    409,
    'EXCHANGE_CHANGE_NOT_PENDING',
    'Правка с этим номером — не столкновение и не допущение: разбирать в ней нечего. Обновите карту и выберите правку среди неразобранных.',
  ],
  noSignature: [
    409,
    'EXCHANGE_NO_SIGNATURE',
    'Правку нечем подписать: учётной записи нет. Войдите снова и повторите правку.',
  ],
  requestId: [
    422,
    'EXCHANGE_INVALID_REQUEST_ID',
    'Ключ запроса — не UUID. Передайте в request_id новый UUID и повторите правку.',
  ],
  projectMissing: [
    404,
    'EXCHANGE_PROJECT_NOT_FOUND',
    'Проект не найден. Проверьте, что он подключён на этом устройстве.',
  ],
  mapMissing: [
    404,
    'EXCHANGE_MAP_NOT_FOUND',
    'Карты нет в базе проекта. Загрузите карты проекта из файлов форка.',
  ],
} as const satisfies Record<string, readonly [number, string, string]>

function refused(reason: keyof typeof REFUSALS) {
  const [status, code, detail] = REFUSALS[reason]
  return new Refused(status, code, detail)
}
const answer = ({ status, code, detail }: Refused) => problem(status, 'Refused', code, detail)

// Номер нового узла — на единицу больше любого номера его буквы у узлов карты: точки — «1», «2» (у «7.1» номер 7),
// триггеры — Т1, события — С1. Удаления в моке нет, поэтому номера карты — все, какие в ней были, и прежний номер не
// вернётся.
const LETTER = { point: '', trigger: 'Т', event: 'С' } as const

function nextNumber(nodes: Content['nodes'], kind: Kind): string {
  const letter = LETTER[kind]
  const numbers = nodes.map(({ id }) => {
    const [head = ''] = (id.startsWith(letter) ? id.slice(letter.length) : '').split('.')
    return /^\d+$/.test(head) ? Number(head) : 0
  })
  return `${letter}${Math.max(0, ...numbers) + 1}`
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const empty = (value: unknown) => value === undefined || value === null

// id узлов у всех видов общий, а адрес узла несёт вид: правка события не находит точку с тем же id.
function nodeOf(content: Content, kind: string, id: string | undefined) {
  const node = content.nodes.find((item) => item.id === id && item.type === kind)
  if (!node) throw refused('notFound')
  return node
}

// Новый узел — в конце списка, id из адреса, а без него — следующий номер; id первым полем, за ним — вид.
function planAdd(
  content: Content,
  map: string,
  kind: Kind,
  id: string | undefined,
  change: Change,
) {
  const value = Fields.safeParse(change.value).data
  if (change.target.field !== undefined || !value || 'id' in value) throw refused('invalid')
  if (value.type !== undefined && value.type !== kind) throw refused('invalid')
  const number = id ?? nextNumber(content.nodes, kind)
  if (content.nodes.some((node) => node.id === number)) throw refused('idTaken')
  const node = { id: number, type: kind, ...value }
  content.nodes.push(node)
  return [{ ref: `xpm:${kind}:${map}/${number}`, op: 'добавление', after: node } satisfies Item]
}

// Имя латиницей, как у бэкенда и утилиты слоя: строчные, транслит, остальное — «_», не длиннее 24 знаков по границе
// слова.
const TRANSLIT: Record<string, string> = {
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
  й: 'y',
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
  х: 'kh',
  ц: 'ts',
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

function latin(name: string): string {
  const id = [...name.toLowerCase()]
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (id.length <= 24) return id
  const cut = id.slice(0, 24)
  const word = cut.lastIndexOf('_')
  return word > 0 ? cut.slice(0, word) : cut
}

const Channels = z.array(z.looseObject({ id: z.string(), name: z.string() }))

// Новый канал — в конце каналов карты: id из адреса, а без него — латиницей из имени; занятый — с номером через «_».
function planChannel(content: Content, map: string, id: string | undefined, change: Change) {
  const value = Fields.safeParse(change.value).data
  const name = typeof value?.name === 'string' ? value.name : ''
  if (change.target.field !== undefined || !value || 'id' in value || name === '') {
    throw refused('invalid')
  }
  const channels = Channels.parse(content.channels ?? [])
  const taken = (own: string) => channels.some((channel) => channel.id === own)
  if (id !== undefined && taken(id)) throw refused('idTaken')
  const base = id ?? (latin(name) || 'channel')
  let own = base
  for (let n = 2; taken(own); n += 1) own = `${base}_${n}`
  const channel = { id: own, ...value }
  content.channels = [...channels, channel]
  return [{ ref: `xpm:channel:${map}/${own}`, op: 'добавление', after: channel } satisfies Item]
}

// Номер нового элемента списка — с буквой вида, как у бэкенда у зоны и коридора; у этапа бэкенд пишет id латиницей из
// имени, мок — номером: id этапа кабинет только сравнивает.
const PART_LETTER = { stage: 's', zone: 'z', corridor: 'k' } as const
// Ссылки нового элемента на узлы: этап начинается с узла, зона — участок между точками, коридор — с события и
// событие внутри.
const PART_ENDS = { stage: ['from'], zone: ['from', 'to'], corridor: ['from', 'event'] } as const

function listOf(content: Content, part: Part): Record<string, unknown>[] {
  const key = LISTS[part]
  const list = content[key] ?? []
  content[key] = list
  return list
}

// Новый этап, зона или коридор — в конце своего списка, id первым полем. Ссылка на узел, которого нет, рвёт карту.
function planAddPart(
  content: Content,
  map: string,
  part: Part,
  id: string | undefined,
  change: Change,
) {
  const value = Fields.safeParse(change.value).data
  if (!value || 'id' in value || change.target.field !== undefined) throw refused('invalid')
  const ends = PART_ENDS[part].map((key) => value[key])
  if (!ends.every((end): end is string => typeof end === 'string' && end !== '')) {
    throw refused('invalid')
  }
  const nodes = new Set(content.nodes.map((node) => node.id))
  if (ends.some((end) => !nodes.has(end))) throw refused('broken')
  const list = listOf(content, part)
  const letter = PART_LETTER[part]
  const top = Math.max(
    0,
    ...list.map((item) => Number(/^\D*(\d+)$/.exec(String(item.id))?.[1] ?? 0)),
  )
  const number = id ?? `${letter}${top + 1}`
  if (list.some((item) => item.id === number)) throw refused('idTaken')
  const element = { id: number, ...value }
  list.push(element)
  return [{ ref: `xpm:${part}:${map}/${number}`, op: 'добавление', after: element } satisfies Item]
}

// Соединение — правка поля links карты целиком: до и после — весь список. Между парой узлов линия одна: обратная
// линия тока — возврат, остальное на той же паре — повтор.
function planConnect(content: Content, map: string, change: Change) {
  const link = Ends.safeParse(change.value).data
  const { field } = change.target
  if (!link || link.from === link.to || (field !== undefined && field !== 'links')) {
    throw refused('invalid')
  }
  const before = content.links
  const repeated = (before ?? []).some(
    (old) =>
      (old.from === link.from && old.to === link.to) ||
      (old.from === link.to && old.to === link.from && (old.type !== 'ток' || link.type !== 'ток')),
  )
  if (repeated) throw refused('linkExists')
  const after = [...(before ?? []), link]
  content.links = after
  const ref = `xpm:map:${map}`
  return [
    before === undefined
      ? ({ ref, field: 'links', op: 'добавление', after } satisfies Item)
      : ({ ref, field: 'links', op: 'изменение', before, after } satisfies Item),
  ]
}

// Перенос узла — только изменённые поля места. На другой дорожке ряд без нового значения снимается: ряды у дорожек
// свои.
function planMove(content: Content, kind: string, id: string | undefined, change: Change) {
  if (change.target.field !== undefined) throw refused('invalid')
  const node: Record<string, unknown> = nodeOf(content, kind, id)
  const place = PlaceSchema.safeParse(change.value).data
  if (!place) throw refused('invalid')
  const next: Record<string, unknown> = { ...place }
  if (place.lane !== undefined && !('row' in place) && place.lane !== node.lane) next.row = null
  const items: Item[] = []
  for (const field of PLACE) {
    if (!(field in next)) continue
    const value = next[field]
    const before = node[field]
    if (empty(value)) {
      if (before !== undefined)
        items.push({ ref: change.target.ref, field, op: 'удаление', before })
      delete node[field]
    } else if (before === undefined) {
      items.push({ ref: change.target.ref, field, op: 'добавление', after: value })
      node[field] = value
    } else if (!same(before, value)) {
      items.push({ ref: change.target.ref, field, op: 'изменение', before, after: value })
      node[field] = value
    }
  }
  if (items.length === 0) throw refused('nothing')
  return items
}

// Правка поля первого уровня: поля не было — добавление, null — поле убрать, то же значение — менять нечего. id и вид
// узла не правят: от них зависят адрес и правила карты.
function planEdit(content: Content, kind: string, id: string | undefined, change: Change) {
  const { field, ref } = change.target
  if (field === undefined || field === 'id' || field === 'type') throw refused('invalid')
  const list = kind === 'lane' ? content.lanes : kind === 'zone' ? listOf(content, 'zone') : null
  const own = list?.find((item) => item.id === id)
  if (list && !own) throw refused('notFound')
  if (kind === 'zone') checkSpan(content, field, change.value)
  const element: Record<string, unknown> =
    kind === 'map' ? content : (own ?? nodeOf(content, kind, id))
  const before = element[field]
  if (empty(change.value)) {
    if (before === undefined) throw refused('nothing')
    delete element[field]
    return [{ ref, field, op: 'удаление', before } satisfies Item]
  }
  if (same(before, change.value)) throw refused('nothing')
  element[field] = change.value
  return [
    before === undefined
      ? ({ ref, field, op: 'добавление', after: change.value } satisfies Item)
      : ({ ref, field, op: 'изменение', before, after: change.value } satisfies Item),
  ]
}

// Участок зоны ссылается на узлы и дорожки карты: ссылка на то, чего нет, рвёт карту.
function checkSpan(content: Content, field: string, value: unknown) {
  const nodes = new Set(content.nodes.map(({ id }) => id))
  const lanes = new Set(content.lanes.map(({ id }) => id))
  const fine =
    field === 'lanes'
      ? z
          .array(z.string())
          .safeParse(value)
          .data?.every((lane) => lanes.has(lane))
      : field !== 'from' && field !== 'to'
        ? true
        : typeof value === 'string' && nodes.has(value)
  if (!fine) throw refused('invalid')
}

// Удаление узла — вместе с его линиями: поле links карты до и после, как у соединения, и сам узел. Отмена кладёт
// узел обратно и возвращает линии.
function planRemove(content: Content, map: string, kind: string, id: string | undefined) {
  const node = nodeOf(content, kind, id)
  const items: Item[] = []
  const before = content.links
  const after = before?.filter((link) => link.from !== node.id && link.to !== node.id)
  if (before && after && after.length < before.length) {
    content.links = after
    items.push({ ref: `xpm:map:${map}`, field: 'links', op: 'изменение', before, after })
  }
  content.nodes.splice(content.nodes.indexOf(node), 1)
  items.push({ ref: `xpm:${kind}:${map}/${node.id}`, op: 'удаление', before: node })
  return items
}

// Элемент правки ложится на карту: поле — значение или его нет, элемент целиком — в конец своего списка или прочь.
function put(content: Content, item: Item) {
  const [, kind = '', , id] = ADDRESS.exec(item.ref) ?? []
  const part = Part.safeParse(kind).data
  const list: Record<string, unknown>[] =
    kind === 'lane' ? content.lanes : part ? listOf(content, part) : content.nodes
  if (item.field === undefined) {
    const at = list.findIndex((element) => element.id === id)
    if (at >= 0) list.splice(at, 1)
    if (item.op !== 'удаление') list.push(Fields.parse(item.after))
    return
  }
  const element = kind === 'map' ? content : list.find((entry) => entry.id === id)
  if (!element) throw refused('notFound')
  if (item.op === 'удаление') delete element[item.field]
  else element[item.field] = item.after
}

// Обратные элементы в обратном порядке — на карту сейчас. Значение каждого сейчас — то, что правка оставила, иначе
// обратное затёрло бы чужое изменение.
function reverse(content: Content, items: Item[]): Item[] {
  return items.toReversed().map((item) => {
    const now = valueAt(content, item)
    const kept = item.op === 'удаление' ? now === undefined : same(now, item.after)
    if (!kept) throw refused('elementChanged')
    const { ref, field } = item
    const back: Item =
      item.op === 'удаление'
        ? { ref, field, op: 'добавление', after: item.before }
        : item.op === 'добавление'
          ? { ref, field, op: 'удаление', before: now }
          : { ref, field, op: 'изменение', before: now, after: item.before }
    put(content, back)
    return back
  })
}

// Отмена — своей последней правки, и ответ тоже: карта возвращается к виду до неё. Разбор-след карту не менял — отмена
// тоже не меняет, её элементы — след разбора.
function planUndo(content: Content, change: Change, own: Entry | undefined) {
  const n = z.number().int().safeParse(change.value).data
  if (change.target.field !== undefined || n === undefined) throw refused('invalid')
  if (own?.n !== n) throw refused('undoUnavailable')
  // Столкновение на карту не встало: отменять в нём нечего.
  if (own.state !== null) throw refused('undoUnavailable')
  if (own.effect?.length === 0) return own.items
  return reverse(content, own.effect ?? own.items)
}

function plan(content: Content, map: string, change: Change, own: Entry | undefined): Item[] {
  if (content.map?.status === 'stable') throw refused('stable')
  const [, kind = '', slug, id] = ADDRESS.exec(change.target.ref) ?? []
  if (slug !== map) throw refused('invalid')
  if (change.action === 'connect' || change.action === 'undo') {
    if (kind !== 'map' || id !== undefined) throw refused('invalid')
    return change.action === 'undo'
      ? planUndo(content, change, own)
      : planConnect(content, map, change)
  }
  if (change.action === 'add' && kind === 'channel') return planChannel(content, map, id, change)
  const node = Kind.safeParse(kind).data
  if (change.action === 'add' && node) return planAdd(content, map, node, id, change)
  const part = Part.safeParse(kind).data
  if (change.action === 'add' && part) return planAddPart(content, map, part, id, change)
  if (change.action === 'move' && node) return planMove(content, kind, id, change)
  if (change.action === 'edit' && (node || kind === 'lane' || kind === 'zone'))
    return planEdit(content, kind, id, change)
  // Карту целиком правят только линиями: «Снять линию» пишет их список без неё.
  if (
    change.action === 'edit' &&
    kind === 'map' &&
    id === undefined &&
    change.target.field === 'links'
  )
    return planEdit(content, kind, id, change)
  if (change.action === 'remove' && change.target.field !== undefined && (node || kind === 'lane'))
    return planEdit(content, kind, id, { ...change, value: null })
  if (change.action === 'remove' && node) return planRemove(content, map, kind, id)
  throw refused('invalid')
}

// Обратный элемент правки: возвращает место к тому, что было до неё.
const inverse = ({ ref, field, op, before, after }: Item): Item =>
  op === 'добавление'
    ? { ref, field, op: 'удаление', before: after }
    : op === 'удаление'
      ? { ref, field, op: 'добавление', after: before }
      : { ref, field, op: 'изменение', before: after, after: before }

// Карта, какой её видел автор: элементы поздних правок сняты с копии карты в обратном порядке.
function seenOf(content: Content, later: Entry[]): Content {
  const seen = structuredClone(content)
  for (const { items } of later.toReversed()) {
    for (const item of items.toReversed()) put(seen, inverse(item))
  }
  return seen
}

// Пришедшее уже на месте: удалённого нет, у остального значение то же.
const arrived = (content: Content, item: Item) =>
  item.op === 'удаление'
    ? valueAt(content, item) === undefined
    : same(valueAt(content, item), item.after)

// Правка с устаревшего вида считается на карте, какой её видел автор. Её элемент совпал с элементом поздней правки,
// вставшей на карту, — правка ложится столкновением: before — что видел автор, after — что он хотел; иначе — на карту
// сейчас. Отмена и новый элемент не сталкиваются: отмена сверяет карту сейчас, номер нового выдаёт сервер.
function colliding(content: Content, map: string, change: Change, entries: Entry[]) {
  const later = placedAfter(entries, change.expected_version)
  if (change.action === 'undo' || change.action === 'add' || later.length === 0) return null
  const wanted = plan(seenOf(content, later), map, change, undefined)
  const hit = wanted.some((item) =>
    later.some(({ items }) => items.some((other) => overlaps(item, other))),
  )
  if (!hit) return null
  if (wanted.every((item) => arrived(content, item))) throw refused('nothing')
  return wanted
}

// Ответ на правку: элементы правки разбора, встала ли она на карту и что изменила на карте — это возвращает отмена
// ответа. У следа — разбора, который карту не менял, — изменений нет.
interface Answer {
  items: Item[]
  placed: boolean
  effect: Item[]
}

// Подтверждение столкновения: пришедшее встаёт на место действующего — только там, где они расходятся, вид элемента —
// по действующему. Всё пришедшее уже на месте — карта не меняется, элементы — как у отклонения.
function confirm(content: Content, collision: Entry): Answer {
  const moved = collision.items
    .filter((item) => !arrived(content, item))
    .map(({ ref, field, after }) => {
      const current = valueAt(content, { ref, field, op: 'изменение' })
      const item: Item =
        after === undefined
          ? { ref, field, op: 'удаление', before: current }
          : current === undefined
            ? { ref, field, op: 'добавление', after }
            : { ref, field, op: 'изменение', before: current, after }
      put(content, item)
      return item
    })
  return moved.length > 0
    ? { items: moved, placed: true, effect: moved }
    : { items: collision.items, placed: false, effect: [] }
}

const ClaimSchema = z.looseObject({ claim: z.looseObject({ state: z.string() }) })
const List = z.array(z.unknown())

// Связи с формулировкой-допущением в значении, которое принесло допущение, — подтверждены подписью и временем разбора,
// откуда формулировка — прежнее; подтверждать нечего — null.
function confirmedRefs(now: unknown, by: string, at: string): unknown[] | null {
  const refs = List.safeParse(now).data
  const claimOf = (ref: unknown) => ClaimSchema.safeParse(ref).data?.claim
  const fresh = (ref: unknown) => claimOf(ref)?.state === 'допущение'
  if (!refs?.some(fresh)) return null
  return refs.map((ref) =>
    fresh(ref)
      ? { ...Fields.parse(ref), claim: { ...claimOf(ref), state: 'подтверждено', by, at } }
      : ref,
  )
}

// Подтверждение допущения: удаления агента встают на карту — до ответа они не действуют, — формулировки его связей
// подтверждены. Элементы разбора — след допущения как есть.
function confirmAssumption(content: Content, assumed: Entry, by: string, at: string): Answer {
  const effect = assumed.items.flatMap((item): Item[] => {
    if (item.op === 'удаление') {
      put(content, item)
      return [item]
    }
    const now = valueAt(content, item)
    const after = item.field === 'refs' ? confirmedRefs(now, by, at) : null
    if (after === null) return []
    const changed: Item = { ref: item.ref, field: item.field, op: 'изменение', before: now, after }
    put(content, changed)
    return [changed]
  })
  return { items: assumed.items, placed: false, effect }
}

// Отклонение допущения: карта возвращается к «было» — добавленное уходит, изменённое — к значению до агента, удаления
// и так не действовали. Допущение из одних удалений карту не меняет: элементы — след допущения как есть.
function rejectAssumption(content: Content, assumed: Entry): Answer {
  const back = reverse(
    content,
    assumed.items.filter(({ op }) => op !== 'удаление'),
  )
  return back.length > 0
    ? { items: back, placed: true, effect: back }
    : { items: assumed.items, placed: false, effect: [] }
}

// Отмена ответа: разобранная правка снова ждёт ответа в прежнем статусе и держит свои места, разбор больше ничего не
// разбирает.
function reopen(entries: Entry[], answer: Entry): Entry[] {
  return entries.map((old) => {
    if (old.n === answer.n) return { ...old, decides: undefined }
    if (old.n !== answer.decides || !old.decided) return old
    return { ...old, state: old.decided.from, decided: undefined }
  })
}

function checkResult(content: Content) {
  const result = ResultSchema.safeParse(content).data
  if (!result) throw refused('invalidResult')
  const lanes = new Set(content.lanes.map(({ id }) => id))
  const ids = new Set(result.nodes.map(({ id }) => id))
  const broken =
    result.nodes.some(({ lane }) => !lanes.has(lane)) ||
    (result.links ?? []).some(({ from, to }) => !ids.has(from) || !ids.has(to))
  if (broken) throw refused('broken')
}

// Тело не по схеме — как у проверки запроса бэкенда: 422 без кода правки.
const unprocessable = () =>
  problem(
    422,
    'Данные не прошли проверку',
    'VALIDATION_FAILED',
    'Данные не прошли проверку. Исправьте указанные поля и повторите запрос.',
  )

const STATES = ['допущение', 'столкновение', 'подтверждено', 'отклонено'] as const

// Запрос листа правок — как у бэкенда: статусы через запятую, адрес элемента, порядок и страница до ста правок.
const ListQuerySchema = z.object({
  state: z
    .string()
    .optional()
    .transform((state) => (state ? state.split(',') : []))
    .pipe(z.array(z.enum(STATES))),
  ref: z.string().max(200).regex(ADDRESS).optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
})

export function changeHandlers(db: DB, journal: Journal) {
  // Итог по ключу запроса: ответ на повтор той же правки.
  const done = new Map<string, unknown>()

  return [
    // Лист правок — журнал карты по отбору, страницей: допущения агента по описи идут первыми. Счётчики — по всему
    // журналу, matched — под отбором.
    http.get('/api/projects/:id/maps/:map/changes', ({ params, request, cookies }) => {
      if (!signedIn(db, cookies)) return unauthorized()
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return notFound()
      const query = ListQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams.entries()),
      )
      if (!query.success) return unprocessable()
      const { state, ref, order, page, size } = query.data
      const all = entriesOf(journal, map).map((entry) => ({
        n: entry.n,
        at: entry.at,
        by: entry.by,
        action: entry.action,
        state: entry.state,
        decided: entry.decided ?? null,
        items: entry.items,
        decides: entry.decides === undefined ? [] : [entry.decides],
      }))
      const count = (wanted: string) => all.filter((change) => change.state === wanted).length
      const matched = all.filter(
        (change) =>
          (state.length === 0 || state.some((wanted) => wanted === change.state)) &&
          (ref === undefined || change.items.some((item) => item.ref === ref)),
      )
      const ordered = order === 'desc' ? matched.toReversed() : matched
      return HttpResponse.json({
        data: {
          map: map.map,
          version: map.version,
          counts: {
            pending: count('допущение') + count('столкновение'),
            assumed: count('допущение'),
            collisions: count('столкновение'),
            confirmed: count('подтверждено'),
            rejected: count('отклонено'),
            matched: matched.length,
          },
          changes: ordered.slice((page - 1) * size, page * size),
        },
        page,
        size,
      })
    }),
    http.post('/api/projects/:id/maps/:map/changes', async ({ params, request, cookies }) => {
      const user = signedIn(db, cookies)
      if (!user) return unauthorized()
      const parsed = ChangeSchema.safeParse(await request.json().catch(() => null))
      if (!parsed.success) return unprocessable()
      const change = parsed.data
      // Подпись правки — имя учётной записи: без него правку нечем подписать.
      if (user.name.trim() === '') return answer(refused('noSignature'))
      // UUID ключа — только в каноническом виде: строчными буквами.
      if (change.request_id !== change.request_id.toLowerCase()) return answer(refused('requestId'))
      const key = `${String(params.id)}/${String(params.map)}:${change.request_id}`
      const repeated = done.get(key)
      if (repeated !== undefined) return HttpResponse.json(repeated)
      if (!db.project.findFirst({ where: { id: { equals: String(params.id) } } })) {
        return answer(refused('projectMissing'))
      }
      const map = mapOf(db, String(params.id), String(params.map))
      if (!map) return answer(refused('mapMissing'))
      if (map.readOnly) return answer(refused('readOnly'))
      if (change.seen_load !== map.loadedAt) return answer(refused('viewStale'))
      // Версии больше журнальной у карты не было: такой вид кабинет видеть не мог.
      if (change.expected_version > map.version) return answer(refused('ahead'))

      const content = ContentSchema.parse(contentOf(db, map))
      const entries = entriesOf(journal, map)
      const own = entries.findLast(({ by }) => by === user.name)
      const at = new Date().toISOString().slice(0, 16).replace('T', ' ')
      let entry: Entry
      try {
        const wanted = colliding(content, map.map, change, entries)
        entry = {
          n: map.version + 1,
          by: user.name,
          at,
          action: change.action,
          seen: change.expected_version,
          items: wanted ?? plan(content, map.map, change, own),
          state: wanted ? 'столкновение' : null,
          // Отмена разбора-следа карту не меняет: её элементы — след.
          placed: !wanted && !(change.action === 'undo' && own?.effect?.length === 0),
        }
        if (entry.state === null) {
          const taken = takenOf(entries)
          if (entry.items.some(({ ref }) => taken.has(ref))) throw refused('locked')
          checkResult(content)
        }
      } catch (error) {
        return answer(error instanceof Refused ? error : refused('invalid'))
      }
      // Столкновение карту не меняет: оно — в журнале, на карте — прежнее.
      db.map.update({
        where: { id: { equals: map.id } },
        data: {
          ...(entry.state === null && { content: JSON.stringify(content) }),
          version: entry.n,
          lastChangeAt: at,
          lastChangeBy: user.name,
        },
      })
      const undone = change.action === 'undo' && own?.decides !== undefined
      journal.set(map.id, [...(undone ? reopen(entries, own) : entries), entry])
      const items = entry.state === null ? entry.items : placedItems(content, entries, entry)
      const result = { data: { n: entry.n, version: entry.n, state: entry.state, items } }
      done.set(key, result)
      return HttpResponse.json(result)
    }),

    http.post(
      '/api/projects/:id/maps/:map/changes/:n/decision',
      async ({ params, request, cookies }) => {
        const user = signedIn(db, cookies)
        if (!user) return unauthorized()
        const asked = DecisionSchema.safeParse(await request.json().catch(() => null))
        if (!asked.success) return unprocessable()
        const body = asked.data
        if (body.request_id !== body.request_id.toLowerCase()) return answer(refused('requestId'))
        const key = `${String(params.id)}/${String(params.map)}:${body.request_id}`
        const again = done.get(key)
        if (again !== undefined) return HttpResponse.json(again)
        if (!db.project.findFirst({ where: { id: { equals: String(params.id) } } })) {
          return answer(refused('projectMissing'))
        }
        const row = mapOf(db, String(params.id), String(params.map))
        if (!row) return answer(refused('mapMissing'))
        if (row.readOnly) return answer(refused('readOnly'))
        if (body.seen_load !== row.loadedAt) return answer(refused('viewStale'))

        const n = Number(params.n)
        const entries = entriesOf(journal, row)
        const target = entries.find((entry) => entry.n === n)
        // Правки до журнала мока — по описи и семенам: неразобранных среди них нет.
        if (!target && !(n >= 1 && n <= row.version)) return answer(refused('changeMissing'))
        if (target?.decided) return answer(refused('decided'))
        const from = target?.state
        if (!target || !isOpen(from)) return answer(refused('notPending'))
        const content = ContentSchema.parse(contentOf(db, row))
        const at = new Date().toISOString().slice(0, 16).replace('T', ' ')
        const confirmed = body.decision === 'confirm'
        let decision: Answer
        try {
          if (from === 'допущение') {
            decision = confirmed
              ? confirmAssumption(content, target, user.name, at)
              : rejectAssumption(content, target)
          } else {
            decision = confirmed
              ? confirm(content, target)
              : { items: target.items, placed: false, effect: [] }
          }
          if (decision.effect.length > 0) checkResult(content)
        } catch (error) {
          return answer(error instanceof Refused ? error : refused('invalid'))
        }
        const entry: Entry = {
          n: row.version + 1,
          by: user.name,
          at,
          action: body.decision,
          seen: row.version,
          state: null,
          decides: target.n,
          ...decision,
        }
        const state: Entry['state'] = confirmed ? 'подтверждено' : 'отклонено'
        db.map.update({
          where: { id: { equals: row.id } },
          data: {
            ...(decision.effect.length > 0 && { content: JSON.stringify(content) }),
            version: entry.n,
            lastChangeAt: at,
            lastChangeBy: user.name,
          },
        })
        const decided = { ...target, state, decided: { by: user.name, at, n: entry.n, from } }
        journal.set(row.id, [...entries.map((old) => (old === target ? decided : old)), entry])
        const result = {
          data: {
            n: entry.n,
            version: entry.n,
            state: null,
            items: decision.items,
            decided: { n: target.n, state },
          },
        }
        done.set(key, result)
        return HttpResponse.json(result)
      },
    ),
  ]
}
