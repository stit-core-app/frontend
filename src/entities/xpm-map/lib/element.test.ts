import { type XpmMap, XpmMapSchema } from '../model/schema'
import {
  blockGroups,
  decisionTable,
  elementAt,
  laneContacts,
  linesOf,
  propertiesOf,
  refsOf,
} from './element'

const MAP: XpmMap = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор', rows: [{ id: 'r1', name: 'Сайт' }] },
    {
      id: '1',
      name: 'Регистратура',
      kind: 'агент',
      form: 'машина',
      external: true,
      note: 'МИС',
      rows: [{ id: 'r2', channel: 'tel' }, { id: 'r3' }],
      refs: [{ ref: 'strategy:segment:pacienty', rel: 'служит' }],
    },
  ],
  channels: [
    { id: 'tel', name: 'Телефон' },
    { id: 'mail', name: 'Почта' },
  ],
  nodes: [
    {
      id: '1',
      type: 'point',
      lane: 'p',
      row: 'r1',
      name: 'Выбор врача',
      basis: 'решение',
      edge: 'начало',
      optional: true,
      condition: 'если есть направление',
      control: 'вне контроля',
      control_reason: 'решает пациент',
      wip: true,
      joint: ['Опекун', { name: 'Курьер' }],
      note: 'по отзывам',
      in: ['направление', { text: 'полис', nature: 'вещь', channel: 'mail' }],
      actions: ['читает отзывы'],
      barriers: [
        {
          text: 'нет свободных окон',
          basis: 'гипотеза',
          remedies: [{ text: 'лист ожидания', status: 'строим' }],
        },
        { text: 'не понял цену' },
      ],
      means: [{ text: 'сайт', status: 'есть', channel: 'tel' }],
      out: ['врач выбран'],
      thoughts: ['дорого ли'],
      sections: { Риски: ['уйдёт к конкурентам'] },
      table: {
        columns: ['Условие'],
        rows: [{ cells: ['полис есть'], verdict: 'бесплатно' }, { cells: ['нет'] }],
      },
      refs: [
        { ref: 'strategy:job:vybrat-vracha', rel: 'воплощает', why: 'та же работа' },
        { ref: 'hm:hypothesis:otzyvy', rel: 'проверяет' },
      ],
    },
    {
      id: 'Т1',
      type: 'trigger',
      lane: 'p',
      name: 'Есть полис?',
      note: 'спрашивает регистратор',
      table: {
        columns: ['Ответ'],
        rows: [{ cells: ['да'], to: '1' }, { cells: ['нет'], to: 'С9' }, { cells: ['не знаю'] }],
      },
    },
    {
      id: 'С1',
      type: 'event',
      lane: '1',
      name: 'Запись создана',
      role: 'веха',
      attach: '1',
      source: 'МИС',
      code: '201',
    },
    { id: 'С2', type: 'event', lane: 'x', name: 'Сбой', attach: 'нет' },
    {
      id: '2',
      type: 'point',
      lane: 'p',
      name: 'Пусто',
      table: { columns: ['А'], rows: [{ cells: ['б'] }] },
    },
  ],
  links: [
    {
      from: '1',
      to: 'Т1',
      type: 'ток',
      style: 'штриховая',
      back: true,
      direction: 'синхронное',
      label: 'если записан',
      channel: 'mail',
    },
    {
      from: '1',
      to: 'С1',
      type: 'взаимодействие',
      direction: 'синхронное',
      style: 'штриховая',
      channel: 'fax',
      delay: { time: '2 дня', reason: 'очередь' },
    },
    { from: '2', to: 'нет', type: 'ток' },
  ],
})

const nth = (index: number) => {
  const node = MAP.nodes[index]
  if (!node) throw new Error(`нет узла ${index}`)
  return node
}

const at = (address: string) => {
  const element = elementAt(MAP, address)
  if (!element) throw new Error(`нет ${address}`)
  return element
}

describe('элемент по адресу', () => {
  it('вид и id: узел — со своей дорожкой, дорожка — со своим местом', () => {
    expect(at('point-1')).toMatchObject({
      kind: 'point',
      node: { name: 'Выбор врача' },
      lane: { name: 'Пациент' },
    })
    expect(at('lane-1')).toMatchObject({ kind: 'lane', lane: { name: 'Регистратура' }, index: 1 })
    expect(at('event-С2')).toMatchObject({ kind: 'event', lane: undefined })
  })

  it('вид в адресе не совпал или такого id нет — элемента нет', () => {
    expect(elementAt(MAP, 'trigger-1')).toBeNull()
    expect(elementAt(MAP, 'lane-x')).toBeNull()
    expect(elementAt(MAP, 'zone-1')).toBeNull()
    expect(elementAt(MAP, '1')).toBeNull()
  })

  it('линия — по концам через «>», в обратную сторону её нет', () => {
    expect(at('link-1>Т1')).toMatchObject({ kind: 'link', link: { label: 'если записан' } })
    expect(at('link-2>нет')).toMatchObject({ kind: 'link', link: { from: '2', to: 'нет' } })
    expect(elementAt(MAP, 'link-Т1>1')).toBeNull()
    expect(elementAt(MAP, 'link-1')).toBeNull()
  })
})

describe('блок под точкой', () => {
  it('подразделы по порядку нотации, каналы пунктов — именами, своих разделов — в конце', () => {
    const groups = blockGroups(nth(0), MAP)

    expect(groups.map((group) => group.key)).toEqual([
      'in',
      'actions',
      'table',
      'barriers',
      'means',
      'out',
      'thoughts',
      'own',
    ])
    expect(groups[0]).toEqual({
      key: 'in',
      items: [
        { text: 'направление', channel: '', status: '', thing: false },
        { text: 'полис', channel: 'Почта', status: '', thing: true },
      ],
    })
    expect(groups[3]).toEqual({
      key: 'barriers',
      barriers: [
        {
          text: 'нет свободных окон',
          basis: 'гипотеза',
          remedies: [{ text: 'лист ожидания', channel: '', status: 'строим', thing: false }],
        },
        { text: 'не понял цену', basis: '', remedies: [] },
      ],
    })
    expect(groups[4]).toEqual({
      key: 'means',
      items: [{ text: 'сайт', channel: 'Телефон', status: 'есть', thing: false }],
    })
    expect(groups[7]).toEqual({
      key: 'own',
      title: 'Риски',
      items: [{ text: 'уйдёт к конкурентам', channel: '', status: '', thing: false }],
    })
  })

  it('пустой точки блок пуст; таблица без вердиктов — без последнего столбца', () => {
    const empty = nth(4)
    expect(blockGroups(empty, MAP)).toEqual([
      { key: 'table', table: { columns: ['А'], rows: [['б']], last: null } },
    ])
    expect(blockGroups(nth(3), MAP)).toEqual([])
  })
})

describe('таблица решений', () => {
  it('у точки последний столбец — вердикт строки', () => {
    expect(decisionTable(nth(0), MAP)).toEqual({
      columns: ['Условие'],
      rows: [
        ['полис есть', 'бесплатно'],
        ['нет', ''],
      ],
      last: 'verdict',
    })
  })

  it('у триггера — куда ведёт ветка: имя узла без номера, узла на карте нет — id', () => {
    expect(decisionTable(nth(1), MAP)).toEqual({
      columns: ['Ответ'],
      rows: [
        ['да', 'Выбор врача'],
        ['нет', 'С9'],
        ['не знаю', ''],
      ],
      last: 'to',
    })
  })
})

describe('свойства', () => {
  it('точки — в порядке экрана, признаки — true, пустых нет', () => {
    expect(propertiesOf(at('point-1'), MAP)).toEqual([
      { key: 'lane', value: 'Пациент' },
      { key: 'row', value: 'Сайт' },
      { key: 'basis', value: 'решение' },
      { key: 'edge', value: 'начало' },
      { key: 'optional', value: true },
      { key: 'condition', value: 'если есть направление' },
      { key: 'control', value: true },
      { key: 'control-reason', value: 'решает пациент' },
      { key: 'wip', value: true },
      { key: 'joint', value: 'Опекун, Курьер' },
      { key: 'note', value: 'по отзывам' },
    ])
  })

  it('события: назначение, дорожка, точка вехи именем и номером, источник и код', () => {
    expect(propertiesOf(at('event-С1'), MAP)).toEqual([
      { key: 'role', value: 'веха' },
      { key: 'lane', value: 'Регистратура' },
      { key: 'attach', value: 'Выбор врача, 1' },
      { key: 'source', value: 'МИС' },
      { key: 'code', value: '201' },
    ])
    expect(propertiesOf(at('event-С2'), MAP)).toEqual([
      { key: 'lane', value: 'x' },
      { key: 'attach', value: 'нет' },
    ])
  })

  it('дорожки: вид, форма, внешний участник, ряды по именам или каналам; уточнение — в шапке, не здесь', () => {
    expect(propertiesOf(at('lane-1'), MAP)).toEqual([
      { key: 'lane-kind', value: 'агент' },
      { key: 'lane-form', value: 'машина' },
      { key: 'lane-external', value: true },
      { key: 'lane-rows', value: 'Телефон' },
    ])
    expect(propertiesOf(at('lane-p'), MAP)).toEqual([
      { key: 'lane-kind', value: 'актор' },
      { key: 'lane-form', value: 'человек' },
      { key: 'lane-rows', value: 'Сайт' },
    ])
  })
})

describe('свойства линии', () => {
  it('тока: концы именем и номером, вид, штриховая и возврат, канал и подпись; направления нет', () => {
    expect(propertiesOf(at('link-1>Т1'), MAP)).toEqual([
      { key: 'link-from', value: 'Выбор врача, 1' },
      { key: 'link-to', value: 'Есть полис?, Т1' },
      { key: 'link-type', value: 'ток' },
      { key: 'link-gap', value: true },
      { key: 'link-back', value: true },
      { key: 'link-channel', value: 'Почта' },
      { key: 'link-label', value: 'если записан' },
    ])
  })

  it('взаимодействия: направление и задержка, штриховой нет; канала нет среди каналов — его id', () => {
    expect(propertiesOf(at('link-1>С1'), MAP)).toEqual([
      { key: 'link-from', value: 'Выбор врача, 1' },
      { key: 'link-to', value: 'Запись создана, С1' },
      { key: 'link-type', value: 'взаимодействие' },
      { key: 'link-direction', value: 'синхронное' },
      { key: 'link-channel', value: 'fax' },
      { key: 'link-delay-time', value: '2 дня' },
      { key: 'link-delay-reason', value: 'очередь' },
    ])
    expect(propertiesOf(at('link-2>нет'), MAP)).toEqual([
      { key: 'link-from', value: 'Пусто, 2' },
      { key: 'link-to', value: 'нет' },
      { key: 'link-type', value: 'ток' },
    ])
  })
})

describe('линии', () => {
  const rows = (lines: ReturnType<typeof laneContacts>) =>
    lines.map(({ other, label, channel, delay }) => [other, label, channel, delay])

  it('узла: ток в него — «Откуда», из него — «Куда», взаимодействие — с любого конца', () => {
    const point = linesOf('1', MAP)
    expect(point.from).toEqual([])
    expect(rows(point.to)).toEqual([['Т1', 'если записан', 'Почта', '']])
    expect(rows(point.contact)).toEqual([['С1', '', 'fax', '2 дня']])
    expect(point.to[0]?.link).toBe(MAP.links?.[0])

    const trigger = linesOf('Т1', MAP)
    expect(rows(trigger.from)).toEqual([['1', 'если записан', 'Почта', '']])
    expect(trigger.to).toEqual([])
    expect(rows(linesOf('С1', MAP).contact)).toEqual([['1', '', 'fax', '2 дня']])
    expect(linesOf('9', MAP)).toEqual({ from: [], to: [], contact: [] })
  })

  it('взаимодействия дорожки: другой конец — знак вне её, оба конца на ней — конец линии', () => {
    expect(rows(laneContacts('p', MAP))).toEqual([['С1', '', 'fax', '2 дня']])
    expect(rows(laneContacts('1', MAP))).toEqual([['1', '', 'fax', '2 дня']])
    expect(laneContacts('x', MAP)).toEqual([])

    const inside: XpmMap = { ...MAP, links: [{ from: '1', to: '2', type: 'взаимодействие' }] }
    expect(rows(laneContacts('p', inside))).toEqual([['2', '', '', '']])
  })
})

it('связи элемента — его refs, без них — пусто', () => {
  expect(refsOf(at('point-1')).map((ref) => ref.rel)).toEqual(['воплощает', 'проверяет'])
  expect(refsOf(at('lane-1'))).toHaveLength(1)
  expect(refsOf(at('trigger-Т1'))).toEqual([])
  expect(refsOf(at('link-1>Т1'))).toEqual([])
})
