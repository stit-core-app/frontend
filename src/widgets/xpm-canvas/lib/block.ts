import type { XpmNode } from '@/entities/xpm-map'

export interface BlockItem {
  text: string
  // «Канал: текст» — канал пункта; пустая строка — канала нет.
  channel: string
  // Пометка средства: есть, строим или кандидат.
  tag: string
  thing: boolean
}

export interface BlockBarrier {
  text: string
  basis: string
  remedies: BlockItem[]
}

export interface BlockSection {
  title: string
  items?: BlockItem[]
  barriers?: BlockBarrier[]
  // Таблица решений точки: заголовки и строки.
  table?: string[][]
}

type Item =
  | string
  | { text: string; channel?: string | undefined; status?: string; nature?: string | undefined }

// Разделы, у пунктов которых канал — плашкой: во «Входе» и «Выходе» — со знаком направления, в «Действиях» — в тексте.
export const PLATED = { in: 'Вход', actions: 'Действия', out: 'Выход' } as const

const LISTS = [
  ['Мысли', 'thoughts'],
  ['Чувства', 'feelings'],
  ['Инсайты', 'insights'],
  ['Идеи', 'ideas'],
] as const

// Разделы блока под знаком по порядку нотации; пустых разделов нет. Каналы узла — плашками под именем, не разделом.
export function blockSections(
  node: XpmNode,
  channels: ReadonlyMap<string, string>,
): BlockSection[] {
  const name = (id: string) => channels.get(id) ?? id
  const item = (value: Item): BlockItem => {
    if (typeof value === 'string') return { text: value, channel: '', tag: '', thing: false }
    return {
      text: value.text,
      channel: value.channel ? name(value.channel) : '',
      tag: value.status ?? '',
      thing: value.nature === 'вещь',
    }
  }
  const list = (title: string, values: readonly Item[] | undefined): BlockSection => ({
    title,
    items: (values ?? []).map(item),
  })
  const sections: BlockSection[] = [
    list('Когда бывает', node.condition ? [node.condition] : []),
    list('Вне контроля', node.control_reason ? [node.control_reason] : []),
    list(PLATED.in, node.in),
    list(PLATED.actions, node.actions),
    { title: 'Таблица решений', table: node.type === 'trigger' ? [] : decisionTable(node) },
    {
      title: 'Барьеры',
      barriers: (node.barriers ?? []).map((barrier) => ({
        text: barrier.text,
        basis: barrier.basis ?? '',
        remedies: (barrier.remedies ?? []).map(item),
      })),
    },
    list('Средства', node.means),
    list(PLATED.out, node.out),
    ...LISTS.map(([title, key]) => list(title, node[key])),
    ...Object.entries(node.sections ?? {}).map(([title, values]) => list(title, values)),
  ]
  return sections.filter(({ items, barriers, table }) =>
    [items, barriers, table].some((content) => content !== undefined && content.length > 0),
  )
}

// Таблица решений точки; вердикт — последней колонкой, если он записан хоть у одной строки.
function decisionTable({ table }: XpmNode): string[][] {
  if (!table) return []
  if (table.rows.every((row) => row.verdict === undefined)) {
    return [table.columns, ...table.rows.map((row) => row.cells)]
  }
  return [
    [...table.columns, 'Вердикт'],
    ...table.rows.map((row) => [...row.cells, row.verdict ?? '']),
  ]
}

// Есть ли у узла что показать в карточке без подробностей: уточнение, источник сигнала или разделы блока.
export const cardWorthy = (node: XpmNode, channels: ReadonlyMap<string, string>) =>
  Boolean(node.note) || signalSource(node) !== '' || blockSections(node, channels).length > 0

// Откуда внешний сигнал: система-источник и код статуса.
export function signalSource({ source, code }: XpmNode): string {
  return [source, code ? `код ${code}` : ''].filter(Boolean).join(', ')
}
