import type { XpmMap } from '@/entities/xpm-map'
import { event, flow, lane, makeMap, overlaps, point, sizeOf, touch, trigger } from '../testing'
import { CORNER, GAP, hits, near, type Size, segments } from './geometry'
import { beside, layoutMap } from './layout'

// Таблица решений: строка — куда ведёт ветка и её подпись.
const rowsTable = (rows: [string, string][]) => ({
  columns: ['Что'],
  rows: rows.map(([to, label]) => ({ cells: [label.toLowerCase()], to, label })),
})

const layOut = (map: XpmMap, sizes: Record<string, Size> = {}) =>
  layoutMap(map, (key) => sizeOf(key, sizes))

function lineOf(layout: ReturnType<typeof layOut>, from: string, to: string) {
  const line = layout.lines.find(({ wire }) => wire.from === from && wire.to === to)
  if (!line) throw new Error(`линии ${from} → ${to} нет`)
  return line
}

const textOf = (layout: ReturnType<typeof layOut>, kind: string, key?: string) =>
  layout.texts.find((text) => text.kind === kind && (key === undefined || text.key === key))

// Верх и низ дорожек без хвоста двоичных дробей.
const laneEnds = (layout: ReturnType<typeof layOut>) =>
  layout.lanes.map(({ top, bottom }) => [top, bottom].map((value) => Number(value.toFixed(4))))

const placeOf = (layout: ReturnType<typeof layOut>, id: string) => {
  const found = layout.nodes.find(({ node }) => node.id === id)
  return found && [found.x, found.y]
}

describe('дорожки', () => {
  it('длинное имя дорожки растит её: имя не налезает на соседнюю; без подробностей — по имени без пометки', () => {
    const map = makeMap({
      lanes: [lane('a'), lane('b')],
      nodes: [point('1', 'a'), point('2', 'b')],
      links: [flow('1', '2')],
    })
    const [short] = layOut(map).lanes
    const [a, b] = layOut(map, { 'lane:a': [4, 12] }).lanes
    const [brief] = layoutMap(
      map,
      (key) => sizeOf(key, { 'lane-brief:a': [4, 14] }),
      'overview',
    ).lanes

    expect((short?.bottom ?? 0) - (short?.top ?? 0)).toBeLessThan(12)
    expect((a?.bottom ?? 0) - (a?.top ?? 0)).toBeCloseTo(12)
    expect(b?.top).toBe(a?.bottom)
    expect((brief?.bottom ?? 0) - (brief?.top ?? 0)).toBeCloseTo(14)
  })
})

describe('координаты', () => {
  it('точки одного ряда: шаг столбца 9 d, знак — на линии ряда, блок — под ней', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), point('2')],
        links: [flow('1', '2')],
      }),
    )

    expect(placeOf(layout, '1')).toEqual([6.5, 2.25])
    expect(placeOf(layout, '2')).toEqual([15.5, 2.25])
    expect(lineOf(layout, '1', '2')).toMatchObject({
      points: [
        [7.25, 2.25],
        [14.75, 2.25],
      ],
      arrow: true,
    })
    expect(layout.lanes).toEqual([{ id: 'a', top: 0.95, bottom: 4.8 }])
    expect([layout.width, layout.height]).toEqual([25.5, 4.8])
  })

  it('широкий блок раздвигает столбцы, высокий — дорожку', () => {
    const layout = layOut(
      makeMap({ lanes: [lane('a')], nodes: [point('1'), point('2')], links: [flow('1', '2')] }),
      { 'label:1': [10, 1], 'label:2': [6, 7] },
    )

    expect(placeOf(layout, '2')).toEqual([17.9, 2.25])
    expect(layout.lanes).toEqual([{ id: 'a', top: 0.95, bottom: 10.3 }])
  })

  it('дорожки стоят друг под другом; пустая дорожка видна', () => {
    const layout = layOut(makeMap({ nodes: [point('1'), point('2', 'c')] }))

    expect(laneEnds(layout)).toEqual([
      [0.95, 4.8],
      [4.8, 8.9],
      [8.9, 12.75],
    ])
    expect(layout.height).toBeCloseTo(12.75)
  })

  it('ряды одной дорожки — по силуэту: ряд встаёт под блоком, только если тот над ним', () => {
    const rows = [{ id: 'r1' }, { id: 'r2' }]
    const apart = makeMap({
      lanes: [lane('a', { rows })],
      nodes: [point('1'), point('2', 'a', { row: 'r2', at: 1 })],
    })
    const under = makeMap({
      lanes: [lane('a', { rows })],
      nodes: [point('1'), point('2', 'a', { row: 'r2' })],
    })

    expect(placeOf(layOut(apart, { 'label:1': [6, 5] }), '2')).toEqual([15.5, 4.75])
    expect(placeOf(layOut(under, { 'label:1': [6, 5] }), '2')).toEqual([6.5, 8.75])
  })

  it('карта без узлов — одни дорожки', () => {
    const layout = layOut(makeMap({ nodes: [] }))

    expect(laneEnds(layout)).toEqual([
      [0.5, 4.6],
      [4.6, 8.7],
      [8.7, 12.8],
    ])
    expect(layout).toMatchObject({ width: 42, nodes: [], lines: [], texts: [], missed: [] })
    expect(layout.height).toBeCloseTo(12.8)
  })
})

describe('линии тока', () => {
  it('в другую дорожку — вертикалью в просвете, в знак — слева', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1'), point('2'), point('3', 'b')],
        links: [flow('1', '2'), flow('1', '3')],
      }),
    )
    const [x1, y1] = placeOf(layout, '1') ?? []
    const [x3, y3] = placeOf(layout, '3') ?? []
    const { points } = lineOf(layout, '1', '3')

    expect(points).toHaveLength(4)
    expect(points[0]).toEqual([Number(x1) + 0.75, y1])
    expect(points.at(-1)).toEqual([Number(x3) - 0.75, y3])
    expect(points[1]?.[0]).toBe(points[2]?.[0])
  })

  it('сквозь чужую точку не идёт — обходит её', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), point('2'), point('3')],
        links: [flow('1', '2'), flow('2', '3'), flow('1', '3')],
      }),
    )
    const { points } = lineOf(layout, '1', '3')
    const row = placeOf(layout, '1')?.[1]

    expect(points.length).toBeGreaterThan(2)
    expect(points.some(([, y]) => y !== row)).toBe(true)
  })

  it('возврат — дугой над рядом; входит в знак сверху, а когда верх занят — слева', () => {
    const map = (more: Record<string, unknown>) =>
      makeMap({
        lanes: [lane('a'), lane('b')],
        nodes: [point('1', 'b', more), point('2', 'b'), point('3')],
        links: [flow('1', '2'), flow('2', '1', { back: true })],
      })
    const free = layOut(map({}))
    const busy = layOut(map({ optional: true }))
    const [x, y] = placeOf(free, '1') ?? []

    expect(lineOf(free, '2', '1').points.at(-1)).toEqual([x, Number(y) - 0.75])
    expect(Math.min(...lineOf(free, '2', '1').points.map((p) => p[1]))).toBeLessThan(Number(y) - 1)
    expect(lineOf(busy, '2', '1').points.at(-1)?.[1]).toBe(placeOf(busy, '1')?.[1])
  })

  it.each([
    ['участники', { nodes: { joint: ['Опекун'] }, more: {} }],
    ['веха', { nodes: {}, more: { веха: true } }],
    ['взаимодействие сверху', { nodes: {}, more: { сверху: true } }],
  ])('верх занят: %s — возврат входит слева', (_, { nodes, more }) => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a'), lane('b')],
        nodes: [
          point('0'),
          point('1', 'b', nodes),
          point('2', 'b'),
          ...('веха' in more ? [event('С1', 'b', { role: 'веха', attach: '1' })] : []),
        ],
        links: [
          flow('1', '2'),
          flow('2', '1', { back: true }),
          ...('сверху' in more ? [touch('0', '1')] : []),
        ],
      }),
    )

    expect(lineOf(layout, '2', '1').points.at(-1)?.[1]).toBe(placeOf(layout, '1')?.[1])
  })

  it('ветки триггера выходят из свободных вершин ромба, подпись — у вершины', () => {
    const layout = layOut(
      makeMap({
        nodes: [trigger('Т1', 'b'), point('1'), point('2', 'b'), point('3', 'c')],
        links: [
          flow('Т1', '1', { label: 'вверх' }),
          flow('Т1', '2', { label: 'прямо' }),
          flow('Т1', '3', { label: 'вниз' }),
        ],
      }),
    )
    const [x, y] = placeOf(layout, 'Т1') ?? []
    const from = (to: string) => lineOf(layout, 'Т1', to).points[0]

    expect(from('1')).toEqual([x, Number(y) - 1.1])
    expect(from('2')).toEqual([Number(x) + 1.1, y])
    expect(from('3')).toEqual([x, Number(y) + 1.1])
    expect(textOf(layout, 'branch', '1')?.box).toEqual([
      Number(x) + 1.1,
      Number(y) - 0.375,
      Number(x) + 4.1,
      Number(y) + 0.375,
    ])
    expect(textOf(layout, 'branch', '0')?.box[3]).toBe(Number(y) - 1.1)
    expect(textOf(layout, 'branch', '2')?.box[1]).toBe(Number(y) + 1.1)
  })

  it('веток больше, чем вершин, — вершины делят', () => {
    const ids = ['1', '2', '3', '4', '5']
    const layout = layOut(
      makeMap({
        nodes: [trigger('Т1', 'b'), ...ids.map((id, k) => point(id, ['a', 'b', 'c', 'c', 'a'][k]))],
        links: ids.map((id) => flow('Т1', id)),
      }),
    )

    expect(layout.lines).toHaveLength(5)
    expect(layout.missed).toEqual([])
  })

  it('возврат из триггера выходит из верхней вершины, а когда она занята — из другой', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), point('2'), trigger('Т1')],
        links: [
          flow('1', '2'),
          flow('2', 'Т1'),
          flow('Т1', '2', { back: true }),
          flow('Т1', '1', { back: true, style: 'штриховая' }),
        ],
      }),
    )
    const [x, y] = placeOf(layout, 'Т1') ?? []
    const starts = layout.lines
      .filter(({ wire }) => wire.from === 'Т1')
      .map(({ points }) => points[0])

    expect(starts).toContainEqual([x, Number(y) - 1.1])
    expect(new Set(starts.map(String)).size).toBe(2)
  })

  it('строка таблицы решений триггера ведёт свою линию от правого края таблицы', () => {
    const table = {
      columns: ['Анализы'],
      rows: [
        { cells: ['нет'], to: '1' },
        { cells: ['да'], to: '2' },
      ],
    }
    const layout = layOut(
      makeMap({
        nodes: [trigger('Т1', 'a', { table }), point('1'), point('2', 'b')],
      }),
      { question: [12, 4] },
    )
    const [x, y] = placeOf(layout, 'Т1') ?? []

    expect(lineOf(layout, 'Т1', '1').points[0]).toEqual([Number(x) + 13.1, Number(y) + 1.5])
    expect(lineOf(layout, 'Т1', '2').points[0]).toEqual([Number(x) + 13.1, Number(y) + 2.5])
  })

  it('подпись строки таблицы решений — в начале её ветки, сразу за таблицей, как у ветки триггера', () => {
    const table = {
      columns: ['Анализы'],
      rows: [
        { cells: ['нет'], to: '1', label: 'Нет' },
        { cells: ['да'], to: '2' },
      ],
    }
    const layout = layOut(
      makeMap({
        nodes: [trigger('Т1', 'a', { table }), point('1'), point('2', 'b')],
      }),
      { question: [12, 4] },
    )
    const line = lineOf(layout, 'Т1', '1')
    const [x, y] = line.points[0] ?? []

    expect(textOf(layout, 'branch', String(line.wire.n))?.box).toEqual([
      x,
      Number(y) - 0.375,
      Number(x) + 3,
      Number(y) + 0.375,
    ])
    expect(line.gap?.segment).toBe(0)
    expect(layout.texts.filter(({ kind }) => kind === 'branch')).toHaveLength(1)
  })

  it.each([
    [
      'поворот своей линии у самой таблицы',
      makeMap({
        nodes: [trigger('Т1', 'a', { table: rowsTable([['1', 'По ОМС']]) }), point('1', 'c')],
      }),
      {},
    ],
    [
      'вертикали соседних строк у самой таблицы',
      makeMap({
        nodes: [
          trigger('Т1', 'b', {
            table: rowsTable([
              ['1', 'Да'],
              ['2', 'Ещё нет'],
              ['3', 'Платно'],
            ]),
          }),
          point('1', 'c'),
          point('2', 'a'),
          point('3', 'b'),
        ],
      }),
      { 'line:0': [2, 0.75] },
    ],
    [
      'триггер в последнем столбце, ветка — назад',
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), trigger('Т1', 'a', { table: rowsTable([['1', 'Снова']]) })],
        links: [flow('1', 'Т1')],
      }),
      {},
    ],
    [
      'вертикаль чужой линии у самой таблицы',
      makeMap({
        nodes: [
          trigger('Т1', 'a', { table: rowsTable([['2', 'Платно']]) }),
          point('1', 'c'),
          point('3', 'a'),
          point('2', 'b'),
        ],
        links: [flow('1', '3')],
      }),
      { 'line:0': [2, 0.75] },
    ],
  ] as [string, XpmMap, Record<string, Size>][])(
    'подпись строки не лежит на вертикалях линий: %s — просвет за таблицей шире',
    (_, map, sizes) => {
      const layout = layOut(map, { line: [6, 0.75], ...sizes })
      const rows = layout.lines.filter(({ wire }) => wire.row !== null)
      const boxes = rows.map(({ wire }) => textOf(layout, 'branch', String(wire.n))?.box)
      const verticals = layout.lines.flatMap(({ points }) =>
        segments(points).filter(([[x0], [x1]]) => near(x0, x1)),
      )

      expect(boxes).not.toContain(undefined)
      expect(
        boxes.filter((box) => box && verticals.some((part) => hits(part, box, GAP / 2))),
      ).toEqual([])
      expect(
        rows.every(({ points }, k) => Number(boxes[k]?.[2]) + GAP <= Number(points[1]?.[0])),
      ).toBe(true)
    },
  )

  it('сплошная и штриховая линии одной точки могут начинаться вместе', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1'), point('2'), point('3', 'b')],
        links: [flow('1', '2'), flow('1', '3', { style: 'штриховая' })],
      }),
    )

    expect(layout.missed).toEqual([])
    expect(lineOf(layout, '1', '2').points[0]).toEqual(lineOf(layout, '1', '3').points[0])
  })

  it('строка таблицы последнего триггера ведёт назад — вертикаль в просвете за последним столбцом', () => {
    const table = { columns: ['Что'], rows: [{ cells: ['A'], to: '1' }] }
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), trigger('Т1', 'a', { table })],
        links: [flow('1', 'Т1')],
      }),
      { 'label:Т1': [12, 4] },
    )
    const { points } = lineOf(layout, 'Т1', '1')
    const right = Math.max(...points.map(([x]) => x))

    expect(points.filter(([x]) => x === right)).toHaveLength(2)
    expect(right).toBeGreaterThan(Number(points[0]?.[0]))
    expect(layout.width).toBe(right + 1.5)
  })

  it('возвраты в одну точку сливаются; подпись — на своём участке хода', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), point('2'), point('3')],
        links: [
          flow('1', '2'),
          flow('2', '3'),
          flow('3', '1', { back: true, label: 'снова' }),
          flow('2', '1', { back: true }),
        ],
      }),
    )
    const long = lineOf(layout, '3', '1')
    const top = (points: readonly (readonly number[])[]) =>
      Math.min(...points.map(([, y]) => Number(y)))

    expect(top(long.points)).toBe(top(lineOf(layout, '2', '1').points))
    expect(Number(long.gap?.box[0])).toBeGreaterThan(
      Math.max(...lineOf(layout, '2', '1').points.map(([x]) => x)),
    )
    expect(overlaps(layout)).toEqual([])
  })

  it('ход между рядами, под которым нет точек, — сразу под блоками ряда выше', () => {
    const rows = [{ id: 'r1' }, { id: 'r2' }]
    const layout = layOut(
      makeMap({
        lanes: [lane('a', { rows }), lane('b')],
        nodes: [
          ...['1', '2', '3'].map((id) => point(id)),
          point('н', 'a', { row: 'r2' }),
          ...['б1', 'б2', 'б3'].map((id) => point(id, 'b')),
        ],
        links: [
          flow('1', '2'),
          flow('2', '3'),
          flow('б1', 'б2'),
          flow('б2', 'б3'),
          flow('1', 'б3'),
          flow('б1', '3'),
          flow('2', 'б3'),
        ],
      }),
      { label: [6, 3] },
    )
    const row = Number(placeOf(layout, '1')?.[1])
    const own = Number(placeOf(layout, 'н')?.[1])
    // Какая из линий одной цены пройдёт в просвете между рядами, решает поиск пути; ход в просвете — у блоков выше.
    const levels = [lineOf(layout, '1', 'б3'), lineOf(layout, 'б1', '3')]
      .map(({ points }) => points.map(([, y]) => y).filter((y) => y > row + 0.1 && y < own))
      .filter((level) => level.length > 0)

    expect(levels.length).toBeGreaterThan(0)
    for (const level of levels) {
      expect(level).toHaveLength(2)
      expect(new Set(level).size).toBe(1)
      expect(level[0]).toBeGreaterThan(row + 3.25)
    }
    expect(overlaps(layout)).toEqual([])
  })

  it('верх точки занят и её взаимодействием вверх — возврат входит слева', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('0'), point('1', 'b'), point('2', 'b')],
        links: [flow('1', '2'), flow('2', '1', { back: true }), touch('1', '0')],
      }),
    )
    const { points } = lineOf(layout, '2', '1')

    expect(points.at(-1)?.[1]).toBe(points.at(-2)?.[1])
  })

  it('ветка триггера не идёт по его взаимодействию: выходит из другой вершины', () => {
    const layout = layOut(
      makeMap({
        nodes: [trigger('Т1'), point('1'), point('2', 'b'), point('н', 'c')],
        links: [flow('Т1', '1'), flow('Т1', '2'), touch('Т1', 'н')],
      }),
    )

    expect(lineOf(layout, 'Т1', '1').wire.vertex).toBeNull()
    expect(lineOf(layout, 'Т1', '2').wire.vertex).not.toBe('D')
    expect(lineOf(layout, 'Т1', 'н').points[0]?.[0]).toBe(placeOf(layout, 'Т1')?.[0])
  })

  it('линии, которым в сетке нет места, идут поверх чужих: на карте все линии', () => {
    const ids = Array.from({ length: 12 }, (_, k) => String(k + 1))
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: ids.map((id) => point(id)),
        links: [
          ...ids.slice(1).map((id, k) => flow(String(k + 1), id)),
          ...[1, 2, 3, 4, 5, 6].map((k) => flow(String(13 - k), String(k), { back: true })),
        ],
      }),
    )

    expect(layout.missed).toEqual([])
    expect(layout.lines).toHaveLength(17)
    expect(layout.nodes).toHaveLength(12)
    expect(layout.journal.some((line) => line.endsWith('путь идёт поверх чужих линий'))).toBe(true)
  })

  it('линии-соседки не сливаются: у каждой своя вертикаль', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1'), point('2', 'b'), point('3', 'b'), point('4', 'c')],
        links: [flow('1', '4'), flow('2', '3'), flow('2', '1', { back: true })],
      }),
    )

    expect(layout.missed).toEqual([])
    expect(overlaps(layout)).toEqual([])
  })

  it('вертикаль у правого края знака — правее самого широкого знака столбца: линия не идёт по триггеру', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a'), lane('b'), lane('c')],
        nodes: [point('0'), point('1', 'c'), trigger('T', 'b'), point('2'), point('3', 'b')],
        links: [flow('0', '2'), flow('1', '2'), flow('T', '3'), flow('2', '3')],
      }),
    )
    const [edge = 0] = lineOf(layout, 'T', '3').points[0] ?? []
    const [start, corner, up] = lineOf(layout, '1', '2').points

    // От точки — вправо и вверх у края триггера над ней: на скругление правее начала линии триггера.
    expect(corner?.[1]).toBe(start?.[1])
    expect(corner?.[0]).toBeCloseTo(edge + CORNER)
    expect(up?.[0]).toBe(corner?.[0])
  })
})

describe('взаимодействия', () => {
  it('синхронное — вертикаль без наконечника между краями знаков, направленное — с ним', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1'), point('2', 'b'), point('3', 'c')],
        links: [touch('1', '2', { direction: 'синхронное' }), touch('3', '2')],
      }),
    )
    const [x, y1] = placeOf(layout, '1') ?? []
    const y2 = placeOf(layout, '2')?.[1]
    const y3 = placeOf(layout, '3')?.[1]

    expect(lineOf(layout, '1', '2')).toMatchObject({
      points: [
        [x, Number(y1) + 0.75],
        [x, Number(y2) - 0.75],
      ],
      arrow: false,
    })
    expect(lineOf(layout, '3', '2')).toMatchObject({
      points: [
        [x, Number(y3) - 0.75],
        [x, Number(y2) + 0.75],
      ],
      arrow: true,
    })
  })

  it('у опциональной точки линия доходит до «шляпки», снизу — до знака', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1'), point('2', 'b', { optional: true }), point('3', 'c')],
        links: [touch('1', '2'), touch('2', '3')],
      }),
    )
    const y = Number(placeOf(layout, '2')?.[1])

    expect(lineOf(layout, '1', '2').points.at(-1)?.[1]).toBeCloseTo(y - 1.05)
    expect(lineOf(layout, '2', '3').points[0]?.[1]).toBeCloseTo(y + 0.75)
  })

  it('с задержкой — наклонная; время и канал стоят рядом: место даёт высота дорожки, а не ширина', () => {
    const map = makeMap({
      nodes: [point('1'), point('2', 'b')],
      links: [touch('1', '2', { delay: { time: 'сутки' }, channel: 'mail' })],
      channels: [{ id: 'mail', name: 'Почта' }],
    })
    const layout = layOut(map, { 'label:1': [0.5, 0.2] })

    expect(lineOf(layout, '1', '2').points).toHaveLength(2)
    expect(placeOf(layout, '1')?.[0]).toBe(6.5)
    expect(placeOf(layout, '2')?.[0]).toBe(15.5)
    expect(layout.lanes[0]?.bottom).toBe(4)
    expect(textOf(layout, 'delay', '0')).toBeDefined()
    expect(textOf(layout, 'channel', '0')).toBeDefined()
    expect(overlaps(layout)).toEqual([])
  })

  it('наклонная обходит чужой блок: сначала до столбца получателя, дальше по нему', () => {
    const map = makeMap({
      nodes: [point('1'), point('2', 'c')],
      links: [touch('1', '2', { delay: { time: 'сутки' } })],
    })

    expect(lineOf(layOut(map, { 'label:1': [8, 1.5] }), '1', '2').points).toHaveLength(3)
    expect(lineOf(layOut(map, { 'label:1': [8, 12] }), '1', '2').points).toHaveLength(3)
  })

  it('снизу вверх с задержкой — тоже наклонная к получателю', () => {
    const layout = layOut(
      makeMap({
        nodes: [point('1', 'c'), point('2')],
        links: [touch('1', '2', { delay: { time: 'сутки' } })],
      }),
    )
    const { points } = lineOf(layout, '1', '2')

    expect(points[0]?.[1]).toBeGreaterThan(Number(points.at(-1)?.[1]))
  })
})

describe('ряд вех', () => {
  const milestones = {
    nodes: [
      point('1'),
      point('2'),
      point('3', 'b'),
      event('С1', 'a', { role: 'веха', attach: '1' }),
      event('С2', 'a', { role: 'веха', attach: '2' }),
      event('С3', 'b', { role: 'управляющее' }),
    ],
    links: [flow('1', '2'), flow('С3', '3')],
  }

  it('веха стоит над своей точкой, ножка ведёт к ней', () => {
    const layout = layOut(
      makeMap({
        ...milestones,
        stages: [
          { id: 's1', name: 'Начало', from: '1' },
          { id: 's2', name: 'Веха', from: 'С2' },
        ],
      }),
    )
    const [x, y] = placeOf(layout, 'С1') ?? []
    const target = placeOf(layout, '1')

    expect(x).toBe(target?.[0])
    expect(layout.legs[0]).toEqual([
      [x, Number(y) + 0.85],
      [x, Number(target?.[1]) - 0.75],
    ])
    expect(Number(y) + 0.6).toBeLessThan(layout.lanes[0]?.top ?? 0)
    expect(textOf(layout, 'stage', 's1')?.box.slice(0, 2)).toEqual([Number(x) - 0.5, 0.45])
    expect(textOf(layout, 'stage', 's2')?.box[0]).toBe(Number(placeOf(layout, 'С2')?.[0]) - 0.6)
  })

  it('коридор — полосой между вехами, событие — на ней, его линия спускается в дорожку', () => {
    const layout = layOut(
      makeMap({
        ...milestones,
        corridors: [
          { id: 'k1', from: 'С1', to: 'С2', event: 'С3', note: 'Отмена — в любой момент' },
        ],
      }),
    )
    const corridor = layout.corridors[0]

    expect(corridor).toMatchObject({
      x0: placeOf(layout, 'С1')?.[0],
      x1: placeOf(layout, 'С2')?.[0],
      y: placeOf(layout, 'С3')?.[1],
      open: false,
    })
    expect(lineOf(layout, 'С3', '3').points[0]).toEqual([
      placeOf(layout, 'С3')?.[0],
      Number(corridor?.y) + 0.85,
    ])
    expect(textOf(layout, 'corridor', 'k1')?.box[1]).toBeGreaterThan(Number(corridor?.y))
    expect(overlaps(layout)).toEqual([])
  })

  it('открытый коридор тянется до края карты; второй встаёт строкой ниже', () => {
    const layout = layOut(
      makeMap({
        ...milestones,
        corridors: [
          { id: 'k1', from: 'С1', event: 'С3' },
          { id: 'k2', from: 'С2', event: 'С3' },
        ],
      }),
    )
    const [first, second] = layout.corridors

    expect(first?.open).toBe(true)
    expect(first?.x1).toBeCloseTo(layout.width - 1, 0)
    expect(second?.y).toBeGreaterThan(Number(first?.y))
  })

  it('две линии события коридора выходят из него вместе', () => {
    const layout = layOut(
      makeMap({
        ...milestones,
        nodes: [...milestones.nodes, point('4', 'c')],
        links: [...milestones.links, flow('С3', '4')],
        corridors: [{ id: 'k1', from: 'С1', event: 'С3' }],
      }),
    )

    expect(lineOf(layout, 'С3', '4').points[0]).toEqual(lineOf(layout, 'С3', '3').points[0])
  })

  it('подпись события шире, пока не мешает соседней вехе', () => {
    const layout = layOut(makeMap(milestones), { 'strip-640:С1': [12, 1], 'strip-448:С1': [7, 1] })
    const widths = Object.fromEntries(layout.nodes.map(({ node, strip }) => [node.id, strip]))

    expect(widths).toMatchObject({ 1: null, С1: 448, С2: 640 })
    expect(
      layOut(makeMap(milestones), { strip: [30, 1] }).nodes.find(({ node }) => node.id === 'С1')
        ?.strip,
    ).toBe(256)
  })
})

describe('подписи', () => {
  const pair = { lanes: [lane('a')], nodes: [point('1'), point('2')] }

  it('подпись линии стоит в её разрыве', () => {
    const layout = layOut(makeMap({ ...pair, links: [flow('1', '2', { label: 'ждёт' })] }))
    const line = lineOf(layout, '1', '2')
    const [left, top, right, bottom] = textOf(layout, 'line', '0')?.box ?? [0, 0, 0, 0]

    expect(line.gap).toEqual({ segment: 0, box: [left, top, right, bottom] })
    expect((top + bottom) / 2).toBe(2.25)
    expect(left).toBeGreaterThan(Number(line.points[0]?.[0]))
    expect(right).toBeLessThan(Number(line.points[1]?.[0]))
  })

  it('подписи не хватает места — столбцы раздвигаются', () => {
    const map = makeMap({ ...pair, links: [flow('1', '2', { label: 'ждёт' })] })
    const wide = layOut(map, { line: [9, 0.75] })
    const [left, , right] = textOf(wide, 'line', '0')?.box ?? [0, 0, 0, 0]

    expect(right - left).toBe(9)
    expect(Number(placeOf(wide, '2')?.[0])).toBeGreaterThan(Number(placeOf(layOut(map), '2')?.[0]))
    expect(overlaps(wide)).toEqual([])
  })

  it('имя ряда — над его первой точкой, участники — над совместной точкой', () => {
    const layout = layOut(
      makeMap({
        lanes: [
          lane('a', {
            rows: [
              { id: 'r1', name: 'САЙТ' },
              { id: 'r2', name: 'ПУСТО' },
            ],
          }),
        ],
        nodes: [
          point('1', 'a', { joint: ['Опекун', { name: 'Бот', form: 'машина' }] }),
          point('2', 'a', { joint: ['Опекун', { name: 'Бот' }] }),
          point('3'),
          point('4'),
          event('С1'),
        ],
        links: [flow('1', '2'), flow('2', '3'), flow('3', '4'), flow('4', 'С1')],
      }),
    )
    const y = Number(placeOf(layout, '1')?.[1])

    expect(textOf(layout, 'row', 'a/r1')?.box[3]).toBeLessThan(y)
    expect(textOf(layout, 'row', 'a/r2')).toBeUndefined()
    expect(layout.texts.filter(({ kind }) => kind === 'joint').map(({ key }) => key)).toEqual([
      '1',
      '3',
    ])
    expect(textOf(layout, 'joint', '1')?.box[3]).toBe(y - 0.75)
    expect(overlaps(layout)).toEqual([])
  })

  it('над «шляпкой» опциональной точки участники стоят выше', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1', 'a', { optional: true, joint: ['Опекун'] })],
      }),
    )

    expect(textOf(layout, 'joint')?.box[3]).toBeCloseTo(Number(placeOf(layout, '1')?.[1]) - 1.11)
  })

  it('занятые места: участникам — первое над точкой, имени ряда — над ней', () => {
    const rows = [{ id: 'r1', name: 'САЙТ' }]
    const layout = layOut(
      makeMap({
        lanes: [lane('a', { rows })],
        nodes: [
          point('1', 'a', { joint: ['Опекун'] }),
          point('2'),
          event('С1', 'a', { role: 'веха', attach: '2' }),
        ],
        links: [flow('1', '2')],
      }),
      { joint: [40, 10] },
    )
    const [x, y] = placeOf(layout, '1') ?? []

    expect(textOf(layout, 'joint')?.box).toEqual([
      Number(x) - 0.5,
      Number(y) - 10.75,
      Number(x) + 39.5,
      Number(y) - 0.75,
    ])
    expect(textOf(layout, 'row')?.box.slice(0, 2)).toEqual([Number(x) - 0.5, Number(y) - 1.4])
  })

  it('канал — над линией, у возврата — ближе к её началу; тесно — столбцы раздвигаются', () => {
    const map = (more: Record<string, unknown>) =>
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1'), point('2')],
        links: [flow('1', '2', more), flow('2', '1', { back: true, channel: 'mail' })],
        channels: [{ id: 'mail', name: 'Почта' }],
      })
    const layout = layOut(map({}))
    const [left, , right, bottom] = textOf(layout, 'channel', '1')?.box ?? [0, 0, 0, 0]
    const { points } = lineOf(layout, '2', '1')
    const top = Math.min(...points.map(([, y]) => y))
    const wide = layOut(map({ channel: 'mail' }), { channel: [12, 0.75] })

    expect(bottom).toBeCloseTo(top - 0.2)
    expect(Number(points[0]?.[0]) - right).toBeLessThan(left - Number(points.at(-1)?.[0]))
    expect(Number(placeOf(wide, '2')?.[0])).toBeGreaterThan(15.5)
    expect(overlaps(wide)).toEqual([])
  })

  it('взаимодействие с задержкой и подписью: подпись — в разрыве наклонной', () => {
    const layout = layOut(
      makeMap({
        lanes: [lane('a'), lane('b')],
        nodes: [point('1'), point('2', 'b')],
        links: [touch('1', '2', { label: 'ждёт', delay: { time: 'сутки' } })],
      }),
    )
    const { points, gap } = lineOf(layout, '1', '2')

    expect(points[0]?.[0]).not.toBe(points[1]?.[0])
    expect(gap).toEqual({ segment: 0, box: textOf(layout, 'line', '0')?.box })
    expect(overlaps(layout)).toEqual([])
  })

  it('задержке вверх по карте тоже даёт место верхняя дорожка', () => {
    const map = makeMap({
      nodes: [point('1', 'b'), point('2')],
      links: [touch('1', '2', { delay: { time: 'сутки' } })],
    })
    const layout = layOut(map, { delay: [4, 6] })

    expect(Number(layout.lanes[0]?.bottom)).toBeGreaterThan(Number(layOut(map).lanes[0]?.bottom))
    expect(overlaps(layout)).toEqual([])
  })

  it('стрелки границ карты держат место слева и справа от точки', () => {
    const plain = layOut(makeMap(pair))
    const layout = layOut(
      makeMap({
        lanes: [lane('a')],
        nodes: [point('1', 'a', { edge: 'начало' }), point('2', 'a', { edge: 'продолжение' })],
      }),
      { label: [1, 1] },
    )

    expect(placeOf(plain, '1')).toEqual([6.5, 2.25])
    expect(placeOf(layout, '1')).toEqual([8.75, 2.25])
    expect(layout.width).toBe(27.75)
  })
})

describe('зоны', () => {
  const zoned = (kind: string, more: Record<string, unknown> = {}) =>
    makeMap({
      nodes: [point('1'), point('2'), point('3'), point('4', 'b')],
      links: [flow('1', '2'), flow('2', '3')],
      zones: [{ id: 'z1', kind, from: '3', to: '2', ...more }],
    })

  it('серая зона накрывает столбцы от узла до узла по своим дорожкам; подпись — внутри', () => {
    const layout = layOut(zoned('серая зона', { lanes: ['b', 'a'] }))
    const zone = layout.zones[0]
    const [left, top, right, bottom] = zone?.box ?? [0, 0, 0, 0]
    const [x1] = placeOf(layout, '1') ?? []
    const [x2] = placeOf(layout, '2') ?? []
    const text = textOf(layout, 'zone', 'z1')

    expect(zone).toMatchObject({ id: 'z1', unknown: false, lane: 'b' })
    expect([top, bottom]).toEqual([
      Number(layout.lanes[0]?.top) + 0.3,
      Number(layout.lanes[1]?.bottom) - 0.3,
    ])
    expect(left).toBeGreaterThan(Number(x1) + 6.5)
    expect(left).toBeLessThan(Number(x2))
    expect(right).toBeLessThanOrEqual(layout.width)
    expect(text?.width).toBe(256)
    expect(text?.box[0]).toBeGreaterThan(left)
    expect(text?.box[1]).toBeGreaterThan(top)
    expect(textOf(layout, 'unknown')).toBeUndefined()
    expect(overlaps(layout)).toEqual([])
  })

  it('дорожки не названы — зона во всю высоту; без дорожек карты зоны нет', () => {
    const box = layOut(zoned('серая зона', { lanes: [] })).zones[0]?.box
    const whole = layOut(zoned('серая зона'))

    expect(box).toEqual(whole.zones[0]?.box)
    expect(whole.zones[0]?.box[3]).toBe(Number(whole.lanes[2]?.bottom) - 0.3)
    expect(layOut(zoned('серая зона', { lanes: ['нет'] })).zones).toEqual([])
  })

  it('белое пятно — со знаком «?» ближе к середине', () => {
    const layout = layOut(zoned('белое пятно'))
    const [left, top, right, bottom] = layout.zones[0]?.box ?? [0, 0, 0, 0]
    const mark = textOf(layout, 'unknown', 'z1')?.box ?? [0, 0, 0, 0]

    expect(layout.zones[0]?.unknown).toBe(true)
    expect(Math.abs((mark[0] + mark[2]) / 2 - (left + right) / 2)).toBeLessThan(4)
    expect(Math.abs((mark[1] + mark[3]) / 2 - (top + bottom) / 2)).toBeLessThan(4)
    expect(overlaps(layout)).toEqual([])
  })

  it('знаку «?» не хватает места — дорожка выше; подписи у края зоны — шире просвет', () => {
    const unknown = zoned('белое пятно', { lanes: ['a'] })
    const tall = layOut(unknown, { unknown: [1, 9] })
    const labelled = makeMap({
      lanes: [lane('a')],
      nodes: [point('1'), point('2')],
      links: [flow('1', '2', { label: 'ждёт' })],
      zones: [{ id: 'z1', kind: 'серая зона', from: '2', to: '2' }],
    })
    const wide = layOut(labelled, { line: [9, 0.75] })

    expect(Number(tall.lanes[0]?.bottom)).toBeGreaterThan(Number(layOut(unknown).lanes[0]?.bottom))
    expect(Number(wide.zones[0]?.box[0])).toBeGreaterThan(Number(layOut(labelled).zones[0]?.box[0]))
    expect(overlaps(wide)).toEqual([])
  })

  it('подписи зоны не хватает места — дорожка выше; широкая подпись берётся, если встаёт выше', () => {
    const map = zoned('серая зона', { lanes: ['a'] })
    const tall = layOut(map, { 'zone-256:z1': [6, 9], 'zone-384:z1': [9, 8], zone: [60, 1] })

    expect(Number(tall.lanes[0]?.bottom)).toBeGreaterThan(Number(layOut(map).lanes[0]?.bottom))
    expect(layOut(map, { 'zone-256:z1': [6, 60], 'zone-384:z1': [9, 1] }).texts).toContainEqual(
      expect.objectContaining({ kind: 'zone', width: 384 }),
    )
  })
})

it('места подписи нет и после всех попыток — она стоит у своего места, карта рисуется', () => {
  const layout = layOut(
    makeMap({
      nodes: [
        point('1'),
        point('2'),
        point('3', 'b'),
        point('4', 'c'),
        event('С1', 'a', { role: 'веха', attach: '1' }),
        event('С2', 'b'),
      ],
      links: [
        flow('1', '2', { label: 'длинная' }),
        flow('1', '4', { label: 'длинная' }),
        touch('3', '4', { channel: 'mail', delay: { time: 'сутки' } }),
        flow('С2', '3'),
      ],
      zones: [{ id: 'z1', kind: 'белое пятно', from: '1', to: '2' }],
      corridors: [{ id: 'k1', from: 'С1', event: 'С2', note: 'Заметка' }],
      channels: [{ id: 'mail', name: 'Почта' }],
    }),
    {
      line: [500, 1],
      corridor: [5, 300],
      delay: [1, 300],
      channel: [1, 300],
      zone: [500, 1],
      unknown: [500, 1],
    },
  )

  expect(layout.texts.map(({ kind }) => kind).sort()).toEqual([
    'channel',
    'corridor',
    'delay',
    'line',
    'line',
    'unknown',
    'zone',
  ])
  expect(lineOf(layout, '1', '2').gap?.segment).toBe(0)
  expect(lineOf(layout, '1', '4').gap?.segment).toBe(1)
})

describe('вторая линия пары «туда и обратно»', () => {
  it('путь первой в обратную сторону, сдвинутый вбок на 0,35 d: углы — вдоль обоих отрезков', () => {
    const twin = beside([
      [0, 0],
      [4, 0],
      [4, 3],
      [8, 3],
    ])

    expect(twin.map(([x, y]) => [Number(x.toFixed(2)), Number(y.toFixed(2))])).toEqual([
      [8, 3.35],
      [3.65, 3.35],
      [3.65, 0.35],
      [0, 0.35],
    ])
  })
})

describe('пара «туда и обратно» без места в сетке', () => {
  it('первая линия — запасным путём, вторая — рядом с ней в обратную сторону; обе в журнале', () => {
    const layout = layOut(
      makeMap({
        nodes: [
          point('1'),
          point('2', 'b', { optional: true }),
          point('3', 'a', { optional: true }),
          point('4', 'c'),
          point('5'),
        ],
        links: [
          flow('1', '5', { label: 'дальше' }),
          flow('2', '3'),
          flow('3', '2', { back: true, label: 'правки' }),
          flow('3', '4', { style: 'штриховая', label: 'ждёт' }),
        ],
      }),
    )

    expect(layout.missed).toEqual([])
    expect(layout.journal).toEqual([
      'линия 2 → 3: в сетке места нет, путь идёт поверх чужих линий',
      'линия 3 → 2 идёт рядом с 2 → 3',
    ])
    expect(lineOf(layout, '3', '2').points).toEqual(beside(lineOf(layout, '2', '3').points))
  })
})

describe('раздвигание под подписи', () => {
  it('подписи, которой раздвигание не помогает, просвет растёт на две её ширины и 2 d — дальше она встаёт как есть', () => {
    // Две одинаковые линии с подписями: каждой подписи мешает чужая линия на том же месте, и шире от этого не станет.
    const map = makeMap({
      nodes: [point('1'), point('2')],
      links: [flow('1', '2', { label: 'первая' }), flow('1', '2', { label: 'вторая' })],
    })
    const gap = (sizes: Record<string, Size>) => {
      const layout = layOut(map, sizes)
      return (placeOf(layout, '2')?.[0] ?? 0) - (placeOf(layout, '1')?.[0] ?? 0)
    }

    expect(gap({ line: [2, 0.75] }) - gap({ line: [1, 0.75] })).toBe(2)
  })
})
