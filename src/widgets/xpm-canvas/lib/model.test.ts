import { event, flow, lane, makeMap, point, touch, trigger } from '../testing'
import { buildModel } from './model'

const pairsOf = (model: ReturnType<typeof buildModel>) =>
  model.wires.map(({ kind, from, to }) => `${kind} ${from}→${to}`)

it('ряд узла — свой или первый в дорожке; имя ряда — своё или его канала', () => {
  const model = buildModel(
    makeMap({
      lanes: [
        lane('a', {
          rows: [{ id: 'main' }, { id: 'site', channel: 'web' }, { id: 'tel', name: 'ТЕЛ' }],
        }),
        lane('b'),
      ],
      channels: [{ id: 'web', name: 'Сайт' }],
      nodes: [point('1'), point('2', 'a', { row: 'tel' }), point('3', 'b', { row: 'нет' })],
    }),
  )

  expect(model.rows.map((row) => [row.lane, row.name])).toEqual([
    ['a', ''],
    ['a', 'Сайт'],
    ['a', 'ТЕЛ'],
    ['b', ''],
  ])
  expect(Object.fromEntries(model.rowOf)).toEqual({ 1: 0, 2: 2, 3: 3 })
})

it('линии берут вид, подпись, канал и задержку из файла', () => {
  const model = buildModel(
    makeMap({
      nodes: [point('1'), point('2'), point('3', 'b')],
      links: [
        flow('1', '2', { style: 'штриховая', label: 'ждёт', back: true }),
        touch('1', '3', { direction: 'синхронное', channel: 'web' }),
        touch('3', '2', { delay: { time: 'сутки', reason: 'почта' } }),
        touch('2', '3', { delay: {} }),
      ],
    }),
  )

  expect(model.wires).toMatchObject([
    { n: 0, kind: 'flow', dashed: true, back: true, label: 'ждёт', delay: null, slant: false },
    { n: 1, kind: 'touch', dashed: false, sync: true, channel: 'web', slant: false },
    { n: 2, kind: 'touch', sync: false, delay: { time: 'сутки', reason: 'почта' }, slant: true },
    { n: 3, kind: 'touch', delay: { time: '', reason: '' }, slant: true },
  ])
})

it('строки таблицы решений триггера — ветки тока; у точки таблица веток не даёт', () => {
  const rows = [{ cells: ['да'], to: '2' }, { cells: ['нет'] }, { cells: ['потом'], to: '3' }]
  const model = buildModel(
    makeMap({
      nodes: [
        trigger('Т1', 'a', { table: { columns: ['Есть?'], rows } }),
        point('2', 'a', {
          table: { columns: ['Срок'], rows: [{ cells: ['день'], verdict: 'да' }] },
        }),
        point('3', 'b'),
        trigger('Т2', 'b'),
      ],
    }),
  )

  expect(model.wires).toMatchObject([
    { from: 'Т1', to: '2', kind: 'flow', row: 0 },
    { from: 'Т1', to: '3', kind: 'flow', row: 2 },
  ])
})

it('подпись строки таблицы решений — подпись её ветки; без подписи ветку называют ячейки', () => {
  const rows = [
    { cells: ['не нужны'], to: '2', label: 'Нет' },
    { cells: ['нужны'], to: '3' },
  ]
  const model = buildModel(
    makeMap({
      nodes: [
        trigger('Т1', 'a', { table: { columns: ['Анализы'], rows } }),
        point('2'),
        point('3'),
      ],
    }),
  )

  expect(model.wires).toMatchObject([
    { to: '2', row: 0, label: 'Нет' },
    { to: '3', row: 1, label: '' },
  ])
})

it('вехи и событие коридора стоят в ряду вех, остальные узлы — в дорожках', () => {
  const model = buildModel(
    makeMap({
      nodes: [
        point('1'),
        event('С1', 'a', { role: 'веха', attach: '1' }),
        event('С2', 'b', { role: 'управляющее' }),
        event('С3', 'b', { role: 'старт' }),
        point('2', 'b'),
      ],
      links: [flow('С2', '2')],
      corridors: [{ id: 'k1', from: 'С1', event: 'С2' }],
    }),
  )

  expect(model.strip).toEqual(['С1', 'С2'])
  expect(model.placed).toEqual(['1', 'С3', '2'])
  expect(Object.fromEntries(model.attach)).toEqual({ С1: '1' })
})

describe('битые ссылки карту не роняют', () => {
  it('узел без своей дорожки и второй узел с тем же id не рисуются', () => {
    const model = buildModel(makeMap({ nodes: [point('1'), point('2', 'нет'), point('1', 'b')] }))

    expect(model.ids).toEqual(['1'])
    expect(model.rowOf.get('1')).toBe(0)
  })

  it('не рисуется линия без узла, в себя, в ряд вех и из вехи, взаимодействие внутри одного ряда', () => {
    const model = buildModel(
      makeMap({
        nodes: [
          point('1'),
          point('2'),
          point('3', 'b'),
          event('С1', 'a', { role: 'веха', attach: '1' }),
          event('С2', 'b'),
        ],
        links: [
          flow('1', 'нет'),
          flow('нет', '1'),
          flow('1', '1'),
          flow('1', 'С1'),
          flow('С1', '2'),
          flow('С2', '2'),
          touch('1', '2'),
          touch('С2', '1'),
          touch('1', 'С1'),
          touch('1', '3'),
        ],
        corridors: [{ id: 'k1', from: 'С1', event: 'С2' }],
      }),
    )

    expect(pairsOf(model)).toEqual(['flow С2→2', 'touch 1→3'])
  })

  it('веха без точки встаёт в дорожку', () => {
    const model = buildModel(
      makeMap({
        nodes: [
          trigger('Т1'),
          event('С1', 'a', { role: 'веха' }),
          event('С2', 'a', { role: 'веха', attach: 'нет' }),
          event('С3', 'a', { role: 'веха', attach: 'Т1' }),
        ],
      }),
    )

    expect(model.strip).toEqual([])
    expect(model.placed).toEqual(['Т1', 'С1', 'С2', 'С3'])
  })

  it('коридор рисуется между вехами и с событием, которое запускает точку', () => {
    const corridor = (id: string, more: Record<string, string>) => ({
      id,
      from: 'С1',
      event: 'С3',
      ...more,
    })
    const model = buildModel(
      makeMap({
        nodes: [
          point('1'),
          point('2'),
          event('С1', 'a', { role: 'веха', attach: '1' }),
          event('С2', 'a', { role: 'веха', attach: '2' }),
          event('С3', 'b'),
          event('С4', 'b'),
          event('С5', 'b'),
        ],
        links: [flow('С3', '2'), flow('С4', 'С5')],
        corridors: [
          corridor('открытый', {}),
          corridor('до-вехи', { to: 'С2' }),
          corridor('не-от-вехи', { from: 'С3' }),
          corridor('не-до-вехи', { to: '2' }),
          corridor('не-событие', { event: '1' }),
          corridor('веха', { event: 'С2' }),
          corridor('не-запускает', { event: 'С4' }),
          corridor('без-события', { event: 'нет' }),
        ],
      }),
    )

    expect(model.corridors.map((x) => x.id)).toEqual(['открытый', 'до-вехи'])
  })

  it('зона и этап рисуются, когда их узлы на карте; зона — между узлами дорожек', () => {
    const model = buildModel(
      makeMap({
        nodes: [point('1'), point('2'), event('С1', 'a', { role: 'веха', attach: '1' })],
        zones: [
          { id: 'z1', kind: 'серая зона', from: '1', to: '2' },
          { id: 'z2', kind: 'серая зона', from: '1', to: 'нет' },
          { id: 'z3', kind: 'серая зона', from: 'С1', to: '2' },
        ],
        stages: [
          { id: 's1', name: 'Начало', from: 'С1' },
          { id: 's2', name: 'Конец', from: 'нет' },
        ],
      }),
    )

    expect(model.zones.map((zone) => zone.id)).toEqual(['z1'])
    expect(model.stages.map((stage) => stage.id)).toEqual(['s1'])
  })
})

it('справочники каналов — по списку каналов карты: правка узла их не меняет, другой список — меняет', () => {
  const map = makeMap({ nodes: [point('1')], channels: [{ id: 'web', name: 'Сайт' }] })
  const before = buildModel(map)
  const edited = buildModel({
    ...map,
    nodes: map.nodes.map((node) => ({ ...node, name: 'Другое' })),
  })
  const other = buildModel({ ...map, channels: [{ id: 'web', name: 'Сайт клиники' }] })

  expect(edited.channels).toBe(before.channels)
  expect(edited.channelInfo).toBe(before.channelInfo)
  expect(other.channels.get('web')).toBe('Сайт клиники')
  expect(other.channelInfo).not.toBe(before.channelInfo)
  expect(buildModel(makeMap({ nodes: [point('2')] })).channels).toBe(
    buildModel(makeMap({ nodes: [point('3')] })).channels,
  )
})
