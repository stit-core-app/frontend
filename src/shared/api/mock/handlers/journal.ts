import { z } from 'zod'

const Elements = z.array(z.looseObject({ id: z.string() })).optional()

// Содержание карты, которое разбирает мок: дорожки и узлы с id, у узла — вид; этапы, серые зоны и коридоры — свои
// списки элементов с id; остальное — как есть.
export const ContentSchema = z.looseObject({
  map: z.looseObject({ status: z.string().optional() }).optional(),
  lanes: z.array(z.looseObject({ id: z.string() })),
  nodes: z.array(z.looseObject({ id: z.string(), type: z.string() })),
  links: z.array(z.looseObject({ from: z.string(), to: z.string() })).optional(),
  stages: Elements,
  zones: Elements,
  corridors: Elements,
})

// Этап, серая зона и коридор — элементы своих списков карты: stages, zones, corridors.
export const Part = z.enum(['stage', 'zone', 'corridor'])
export type Part = z.infer<typeof Part>
export const LISTS = { stage: 'stages', zone: 'zones', corridor: 'corridors' } as const

export type Content = z.infer<typeof ContentSchema>

// Адрес элемента — xpm:<вид>:<карта>/<id>; у нового узла id нет — его выдаёт сервер.
export const ADDRESS = /^xpm:([a-z]+):([^/]+)(?:\/(.+))?$/

export interface Item {
  ref: string
  field?: string | undefined
  op: 'добавление' | 'изменение' | 'удаление'
  before?: unknown
  after?: unknown
}

// Правка в журнале мока: номер, кто, когда, действие, с какой версии автор видел карту, что изменилось, статус и
// встала ли она на карту. Столкновение на карту не встало и ждёт выбора, разобранное — подтверждено или отклонено,
// с тем, кто, когда и какой правкой его разобрал; у правки человека статуса нет.
export interface Entry {
  n: number
  by: string
  at: string
  action: string
  seen: number
  items: Item[]
  state: 'столкновение' | 'подтверждено' | 'отклонено' | null
  placed: boolean
  decided?: { by: string; at: string; n: number }
}

// Журнал правок мока по картам. Живёт, пока живут ручки: смена сценария начинает его заново.
export type Journal = Map<string, Entry[]>

// Значение по адресу и полю элемента правки: элемент целиком или его поле; нет — undefined.
export function valueAt(content: Content, { ref, field }: Item): unknown {
  const [, kind = '', , id] = ADDRESS.exec(ref) ?? []
  const part = Part.safeParse(kind).data
  const element: Record<string, unknown> | undefined =
    kind === 'map'
      ? content
      : kind === 'lane'
        ? content.lanes.find((lane) => lane.id === id)
        : part
          ? content[LISTS[part]]?.find((item) => item.id === id)
          : content.nodes.find((node) => node.id === id && node.type === kind)
  return field === undefined ? element : element?.[field]
}

// Пересечение — тот же адрес, и у одного из двух элемент целиком или поле то же.
export const overlaps = (a: Item, b: Item) =>
  a.ref === b.ref && (a.field === undefined || b.field === undefined || a.field === b.field)

// Правки, которые встали на карту после вида автора: столкновения не в счёт.
export const placedAfter = (entries: Entry[], seen: number) =>
  entries.filter(({ n, placed }) => n > seen && placed)

// Элемент столкновения с местом на карте сейчас: что там стоит (места нет — null) и действующая правка — последняя,
// что меняла место после вида автора.
export function placed(content: Content, entries: Entry[], { seen }: Entry, item: Item) {
  const last = placedAfter(entries, seen).findLast(({ items }) =>
    items.some((other) => overlaps(other, item)),
  )
  return {
    ...item,
    current: valueAt(content, item) ?? null,
    ...(last && { change: { n: last.n, by: last.by, at: last.at } }),
  }
}

export const placedItems = (content: Content, entries: Entry[], entry: Entry) =>
  entry.items.map((item) => placed(content, entries, entry, item))

// Неразобранные столкновения журнала карты.
export const unresolved = (entries: Entry[] = []) =>
  entries.filter(({ state }) => state === 'столкновение')

// Неразобранные столкновения карты — как pending у getMap: адреса и элементы с местами на карте сейчас.
export function pendingOf(content: unknown, entries: Entry[]) {
  const open = unresolved(entries)
  if (open.length === 0) return []
  const map = ContentSchema.parse(content)
  return open.map((entry) => ({
    n: entry.n,
    action: entry.action,
    by: entry.by,
    at: entry.at,
    state: entry.state,
    refs: [...new Set(entry.items.map(({ ref }) => ref))],
    items: placedItems(map, entries, entry),
  }))
}

// Места, которые держат неразобранные правки — агента по описи и столкновения журнала: их меняет только разбор.
export const takenOf = (locked: string[], entries: Entry[]) =>
  new Set([...locked, ...unresolved(entries).flatMap(({ items }) => items.map(({ ref }) => ref))])
