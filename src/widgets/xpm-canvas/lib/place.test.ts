import type { XpmNode } from '@/entities/xpm-map'
import { flow, lane, makeMap, point, sizeOf, touch } from '../testing'
import { need } from './access'
import { layoutMap } from './layout'
import { buildModel } from './model'
import { atFor, type Cell, cellAt, cellBeside, cellStep, freeCells, movedTo } from './place'

// Три точки по току в дорожке a; дорожка b пустая, у c во втором ряду своя точка: её столбец в первом ряду c и в
// дорожке a свободен.
const MAP = makeMap({
  lanes: [
    lane('a'),
    lane('b'),
    lane('c', {
      rows: [
        { id: 'r1', name: 'Первый' },
        { id: 'r2', name: 'Второй' },
      ],
    }),
  ],
  nodes: [point('1', 'a'), point('2', 'a'), point('3', 'a'), point('4', 'c', { row: 'r2' })],
  links: [flow('1', '2'), flow('2', '3'), flow('3', '4')],
})
const LAYOUT = layoutMap(MAP, (key) => sizeOf(key))
const CELLS = freeCells(buildModel(MAP), LAYOUT)
const sign = (id: string) => need(LAYOUT.nodes.find(({ node }) => node.id === id))
const band = (id: string) => need(LAYOUT.lanes.find((item) => item.id === id))
const name = (cell: Cell | null) => (cell ? `${cell.lane}${cell.column}` : 'нет')
const cell = (id: string) => need(CELLS.find((item) => name(item) === id))

describe('свободные места', () => {
  it('без подробностей место правее последнего столбца — на ровном шаге общего вида', () => {
    const overview = layoutMap(MAP, (key) => sizeOf(key), 'overview')
    const extra = need(freeCells(buildModel(MAP), overview).find((item) => name(item) === 'a4'))
    const last = need(overview.nodes.find(({ node }) => node.id === '4'))

    expect(overview.step).toBeLessThan(LAYOUT.step)
    expect(extra.x - last.x).toBe(overview.step)
    expect(cell('a4').x - sign('4').x).toBe(LAYOUT.step)
  })

  it('столбцы без узла в первом ряду дорожки и ещё один правее последнего столбца карты', () => {
    expect(CELLS.map(name)).toEqual([
      'a3',
      'a4',
      'b0',
      'b1',
      'b2',
      'b3',
      'b4',
      'c0',
      'c1',
      'c2',
      'c3',
      'c4',
    ])
  })

  it('столбец, через который идёт взаимодействие между дорожками выше и ниже, — не место: узел там отодвинет', () => {
    const crossing = makeMap({
      lanes: [lane('a'), lane('b'), lane('c')],
      nodes: [point('1', 'a'), point('2', 'c')],
      links: [touch('1', '2')],
    })
    const cells = freeCells(
      buildModel(crossing),
      layoutMap(crossing, (key) => sizeOf(key)),
    )

    expect(cells.filter((item) => item.lane === 'b').map(name)).toEqual(['b1'])
    expect(cells.filter((item) => item.lane === 'c').map(name)).toEqual(['c1'])
  })

  it('место — на оси столбца и на линии знаков дорожки; пустой дорожки — посередине', () => {
    expect(cell('b2')).toMatchObject({ x: sign('3').x, y: (band('b').top + band('b').bottom) / 2 })
    expect(cell('a4').y).toBe(sign('1').y)
    expect(cell('a4').x).toBeGreaterThan(sign('4').x)
  })
})

describe('место под указателем', () => {
  it('дорожка — та, в которую попала точка, столбец — ближайший свободный', () => {
    expect(name(cellAt(CELLS, LAYOUT, sign('2').x + 0.4, band('b').top + 0.1))).toBe('b1')
    expect(name(cellAt(CELLS, LAYOUT, sign('1').x, band('a').bottom - 0.1))).toBe('a3')
  })

  it('выше первой дорожки — первая, ниже последней — последняя', () => {
    expect(name(cellAt(CELLS, LAYOUT, 0, -5))).toBe('a3')
    expect(name(cellAt(CELLS, LAYOUT, 0, band('c').bottom + 5))).toBe('c0')
  })
})

describe('стрелки по местам', () => {
  it('влево и вправо — свободные столбцы дорожки; за краем места нет', () => {
    expect(name(cellStep(CELLS, LAYOUT, cell('b1'), 'ArrowRight'))).toBe('b2')
    expect(name(cellStep(CELLS, LAYOUT, cell('b1'), 'ArrowLeft'))).toBe('b0')
    expect(name(cellStep(CELLS, LAYOUT, cell('b3'), 'ArrowLeft'))).toBe('b2')
    expect(name(cellStep(CELLS, LAYOUT, cell('b0'), 'ArrowLeft'))).toBe('нет')
    expect(name(cellStep(CELLS, LAYOUT, cell('b4'), 'ArrowRight'))).toBe('нет')
  })

  it('вверх и вниз — ближайший столбец соседней дорожки; за крайней дорожкой и по другой клавише — нет', () => {
    expect(name(cellStep(CELLS, LAYOUT, cell('b1'), 'ArrowUp'))).toBe('a3')
    expect(name(cellStep(CELLS, LAYOUT, cell('b1'), 'ArrowDown'))).toBe('c1')
    expect(name(cellStep(CELLS, LAYOUT, cell('a4'), 'ArrowUp'))).toBe('нет')
    expect(name(cellStep(CELLS, LAYOUT, cell('c1'), 'ArrowDown'))).toBe('нет')
    expect(name(cellStep(CELLS, LAYOUT, cell('b1'), 'Enter'))).toBe('нет')
  })
})

it('рядом с выбранным узлом — следующий свободный столбец его дорожки, правее места нет — последний', () => {
  expect(name(cellBeside(CELLS, 'b', 1))).toBe('b2')
  expect(name(cellBeside(CELLS, 'b', 4))).toBe('b4')
  expect(name(cellBeside(CELLS, 'нет', 0))).toBe('нет')
})

describe('поле at нового узла', () => {
  const draft = { id: 'новый', type: 'point', lane: 'b', name: 'Новая' } satisfies XpmNode

  it('столбцы без пропусков — at равен столбцу места', () => {
    expect(atFor(MAP, draft, 2)).toBe(2)
    expect(atFor(MAP, draft, 4)).toBe(4)
  })

  it('пропуск между столбцами: at — тот, с которого узел встаёт в столбец места, а не рядом с ним', () => {
    // у точки 2 без линий at 3: столбцы 0 и 3 раскладка сжимает в 0 и 1
    const gap = makeMap({ nodes: [point('1', 'a'), point('2', 'a', { at: 3 })] })

    expect(atFor(gap, draft, 1)).toBe(3)
    expect(atFor(gap, draft, 2)).toBe(4)
    expect(atFor(gap, draft, 0)).toBe(0)
  })
})

describe('новое место узла при переносе', () => {
  it('at ищется без самого узла: его столбец — не лишний столбец карты', () => {
    // 1 и 2 в дорожке a, у 2 at 5; у 3 в дорожке b at 9 — он один в столбце 2. В столбец 1 дорожки b он встаёт с at 5:
    // при at меньше он встал бы в столбец 1, а 2 — в столбец 2.
    const map = makeMap({
      nodes: [point('1', 'a'), point('2', 'a', { at: 5 }), point('3', 'b', { at: 9 })],
    })
    const own = need(map.nodes.find(({ id }) => id === '3'))

    expect(movedTo(map, own, { lane: 'b', column: 1 })).toEqual({ lane: 'b', at: 5 })
  })
})
