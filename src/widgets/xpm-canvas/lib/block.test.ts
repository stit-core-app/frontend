import type { XpmNode } from '@/entities/xpm-map'
import { event, makeMap, point, trigger } from '../testing'
import { blockSections, cardWorthy, signalSource } from './block'

const CHANNELS = new Map([['web', 'Сайт']])

function nodeOf(node: ReturnType<typeof point>): XpmNode {
  const [parsed] = makeMap({ nodes: [node] }).nodes
  if (!parsed) throw new Error('узел не разобран')
  return parsed
}

const plain = { channel: '', tag: '', thing: false }

it('разделы идут по порядку нотации, пустых нет; каналы узла — не разделом блока', () => {
  const node = nodeOf(
    point('1', 'a', {
      optional: true,
      condition: 'если платно',
      control: 'вне контроля',
      control_reason: 'партнёр',
      channels: ['web', 'нет'],
      in: ['вход'],
      actions: ['действие'],
      table: { columns: ['Срок'], rows: [{ cells: ['день'] }] },
      barriers: [{ text: 'барьер' }],
      means: [{ text: 'средство', status: 'есть' }],
      out: ['выход'],
      thoughts: ['мысль'],
      feelings: ['чувство'],
      insights: ['инсайт'],
      ideas: ['идея'],
      sections: { Цифры: ['треть'], Пусто: [] },
    }),
  )

  expect(blockSections(node, CHANNELS).map((section) => section.title)).toEqual([
    'Когда бывает',
    'Вне контроля',
    'Вход',
    'Действия',
    'Таблица решений',
    'Барьеры',
    'Средства',
    'Выход',
    'Мысли',
    'Чувства',
    'Инсайты',
    'Идеи',
    'Цифры',
  ])
  expect(blockSections(nodeOf(point('2')), CHANNELS)).toEqual([])
})

it('пункт: канал — именем, вещь и пометка средства; канала нет в списке — его id', () => {
  const node = nodeOf(
    point('1', 'a', {
      channels: ['web', 'sms'],
      in: [
        'слова',
        { text: 'список', nature: 'данные' },
        { text: 'чек', nature: 'вещь', channel: 'web' },
      ],
      means: [{ text: 'форма', status: 'строим', channel: 'sms' }],
    }),
  )

  expect(blockSections(node, CHANNELS)).toEqual([
    {
      title: 'Вход',
      items: [
        { ...plain, text: 'слова' },
        { ...plain, text: 'список' },
        { text: 'чек', channel: 'Сайт', tag: '', thing: true },
      ],
    },
    { title: 'Средства', items: [{ text: 'форма', channel: 'sms', tag: 'строим', thing: false }] },
  ])
})

it('барьер: на чём держится и средства снятия', () => {
  const node = nodeOf(
    point('1', 'a', {
      barriers: [
        {
          text: 'Не дозвониться',
          basis: 'гипотеза',
          remedies: ['СМС', { text: 'бот', status: 'есть' }],
        },
        { text: 'Дорого' },
      ],
    }),
  )

  expect(blockSections(node, CHANNELS)).toEqual([
    {
      title: 'Барьеры',
      barriers: [
        {
          text: 'Не дозвониться',
          basis: 'гипотеза',
          remedies: [
            { ...plain, text: 'СМС' },
            { ...plain, text: 'бот', tag: 'есть' },
          ],
        },
        { text: 'Дорого', basis: '', remedies: [] },
      ],
    },
  ])
})

describe('таблица решений', () => {
  const columns = ['Натощак']

  it('у точки — раздел блока; вердикт — последней колонкой, если он есть', () => {
    const rows = [{ cells: ['да'], verdict: 'берём' }, { cells: ['нет'] }]
    const withVerdict = nodeOf(point('1', 'a', { table: { columns, rows } }))
    const without = nodeOf(point('2', 'a', { table: { columns, rows: [{ cells: ['да'] }] } }))

    expect(blockSections(withVerdict, CHANNELS)).toEqual([
      {
        title: 'Таблица решений',
        table: [
          ['Натощак', 'Вердикт'],
          ['да', 'берём'],
          ['нет', ''],
        ],
      },
    ])
    expect(blockSections(without, CHANNELS)).toEqual([
      { title: 'Таблица решений', table: [['Натощак'], ['да']] },
    ])
  })

  it('у триггера таблица стоит у ромба, а не в блоке', () => {
    const node = nodeOf(
      trigger('Т1', 'a', { table: { columns, rows: [{ cells: ['да'], to: '1' }] } }),
    )

    expect(blockSections(node, CHANNELS)).toEqual([])
  })
})

it('источник внешнего сигнала — система и код статуса', () => {
  expect(signalSource(nodeOf(event('С1', 'a', { source: 'ЛИС', code: '40' })))).toBe('ЛИС, код 40')
  expect(signalSource(nodeOf(event('С1', 'a', { source: 'ЛИС' })))).toBe('ЛИС')
  expect(signalSource(nodeOf(event('С1')))).toBe('')
})

it('карточка без подробностей — у узла с уточнением, источником сигнала или блоком; у голого узла её нет', () => {
  const none = new Map<string, string>()
  expect(cardWorthy(nodeOf(point('1', 'a', { note: 'с телефона' })), none)).toBe(true)
  expect(cardWorthy(nodeOf(point('1', 'a', { in: ['направление'] })), none)).toBe(true)
  expect(cardWorthy(nodeOf(event('С1', 'a', { source: 'МИС' })), none)).toBe(true)
  expect(cardWorthy(nodeOf(point('1')), none)).toBe(false)
})
