import { XpmMapResponseSchema, XpmMapSchema } from './schema'

type Extra = Record<string, unknown>

const card = (more: Extra = {}) => ({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'пациент', name: 'Пациент', kind: 'агент' }],
  nodes: [],
  ...more,
})

const node = (type: string, more: Extra = {}) =>
  card({ nodes: [{ id: '1', type, lane: 'пациент', name: 'Узел', ...more }] })

// Первая находка разбора: где и что не так; пусто — карта верна.
const firstIssue = (input: unknown) => {
  const issue = XpmMapSchema.safeParse(input).error?.issues[0]
  return issue && `${issue.path.join('.')}: ${issue.message}`
}

describe('XpmMapSchema', () => {
  it('наименьшая карта: паспорт, дорожка и ни одного узла', () => {
    expect(firstIssue(card())).toBeUndefined()
  })

  it.each([
    ['не формат 4', card({ xpm: 3 }), 'xpm: Версия формата карты — 4'],
    ['без дорожек', card({ lanes: [] }), 'lanes: У карты нет дорожек'],
    [
      'id с пробелом',
      card({ lanes: [{ id: 'два слова', name: 'Роль', kind: 'агент' }] }),
      'lanes.0.id: Id — буквы и цифры, затем ещё точка, дефис и подчёркивание',
    ],
    [
      'пустое имя',
      card({ lanes: [{ id: 'а', name: '', kind: 'агент' }] }),
      'lanes.0.name: Пустой текст',
    ],
    [
      'pair не slug',
      card({ map: { ...card().map, pair: 'Запись' } }),
      'map.pair: Slug — латиница в нижнем регистре и дефисы',
    ],
    [
      'адрес без слоя',
      card({ map: { ...card().map, refs: [{ ref: 'Продукт', rel: 'служит' }] } }),
      'map.refs.0.ref: Адрес — <слой>:<вид>:<slug>',
    ],
    [
      'дата не ГГГГ-ММ-ДД',
      card({
        map: {
          ...card().map,
          refs: [
            {
              ref: 'product:card:a',
              rel: 'служит',
              claim: { state: 'допущение', by: 'агент', at: '2026-13-01', origin: 'агент' },
            },
          ],
        },
      }),
      'map.refs.0.claim.at: Дата — ГГГГ-ММ-ДД',
    ],
    [
      'назначение события не из списка',
      node('event', { role: 'финиш' }),
      'nodes.0.role: Назначения события нет в списке',
    ],
  ])('%s — отказ с причиной', (_, input, reason) => {
    expect(firstIssue(input)).toBe(reason)
  })

  it('назначение события — точное слово списка', () => {
    for (const role of ['старт', 'веха', 'управляющее', 'зарубка', 'внешний сигнал']) {
      expect(firstIssue(node('event', { role }))).toBeUndefined()
    }
    expect(firstIssue(node('event', { role: 'веха 2' }))).toBeDefined()
  })

  it('сдвиг столбца — целое не меньше нуля', () => {
    expect(firstIssue(node('point', { at: 0 }))).toBeUndefined()
    expect(firstIssue(node('point', { at: -1 }))).toBeDefined()
    expect(firstIssue(node('point', { at: 1.5 }))).toBeDefined()
  })

  it.each([
    ['point', { attach: '2' }, 'nodes.0.attach: Поле attach не бывает у узла point'],
    ['point', { role: 'веха' }, 'nodes.0.role: Поле role не бывает у узла point'],
    ['trigger', { joint: ['Опекун'] }, 'nodes.0.joint: Поле joint не бывает у узла trigger'],
    ['event', { optional: true }, 'nodes.0.optional: Поле optional не бывает у узла event'],
    [
      'event',
      { table: { columns: ['Что'], rows: [] } },
      'nodes.0.table: Поле table не бывает у узла event',
    ],
  ])('у узла %s нет чужих полей: %o', (type, more, reason) => {
    expect(firstIssue(node(type, more))).toBe(reason)
  })

  it('строка таблицы ведёт линию только у триггера, итог держит только у точки', () => {
    const table = (row: Extra) => ({
      table: { columns: ['Что'], rows: [{ cells: ['A'], ...row }] },
    })

    expect(firstIssue(node('trigger', table({ to: '2' })))).toBeUndefined()
    expect(firstIssue(node('point', table({ verdict: 'да' })))).toBeUndefined()
    expect(firstIssue(node('point', table({ to: '2' })))).toBe(
      'nodes.0.table.rows.0.to: Строка таблицы point не держит поле to',
    )
    expect(firstIssue(node('trigger', table({ verdict: 'да' })))).toBe(
      'nodes.0.table.rows.0.verdict: Строка таблицы trigger не держит поле verdict',
    )
  })
})

describe('XpmMapResponseSchema', () => {
  it('адрес карты — два slug, содержимое — карта', () => {
    const response = { project: 'klinika', slug: 'zapis-k-vrachu', content: card() }

    expect(XpmMapResponseSchema.parse(response)).toEqual(response)
    expect(XpmMapResponseSchema.safeParse({ ...response, slug: '../etc' }).success).toBe(false)
    expect(XpmMapResponseSchema.safeParse({ ...response, content: {} }).success).toBe(false)
  })
})
