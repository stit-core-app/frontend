import { layoutMap, type MapLayout } from '../lib/layout'
import { buildModel } from '../lib/model'
import { event, flow, makeMap, point, sizeOf, trigger } from '../testing'
import { bandCuts, type StageMarks, stageBand, stageMarks } from './stages'

// Раскладка с узлами в заданных местах: x — середина знака в d.
function laid(nodes: Record<string, unknown>[], places: Record<string, number>): MapLayout {
  const map = makeMap({ nodes })
  const layout = layoutMap(map, (key) => sizeOf(key))
  return {
    ...layout,
    nodes: layout.nodes.map((place) => ({ ...place, x: places[place.node.id] ?? place.x })),
    texts: [
      { kind: 'stage', key: 'b', box: [9, 0.45, 15, 1.825] },
      { kind: 'stage', key: 'a', box: [1, 0.45, 7, 1.825] },
    ],
    width: 30,
    height: 12,
  }
}

describe('этапы на карте', () => {
  it('граница — на 0,25 d левее самого широкого знака первого столбца этапа; этапы — слева направо', () => {
    const layout = laid([point('1', 'a'), point('2', 'a'), trigger('Т1', 'b'), event('С1', 'c')], {
      '1': 2,
      '2': 10,
      Т1: 10.2,
      С1: 18,
    })
    const marks = stageMarks(layout, [
      { id: 'b', name: 'Запись', from: '2' },
      { id: 'a', name: 'Обращение', from: '1' },
    ])

    // У точки 1 половина знака — 0,5 d; у столбца точки 2 шире всех ромб триггера — 0,85 d.
    expect(marks.list).toEqual([
      { id: 'a', name: 'Обращение', x: (2 - 0.5 - 0.25) * 32, label: [32, 14.4, 224, 58.4] },
      { id: 'b', name: 'Запись', x: (10.2 - 0.85 - 0.25) * 32, label: [288, 14.4, 480, 58.4] },
    ])
    expect(marks.first).toBe((2 - 0.5 - 0.25) * 32)
    expect([marks.width, marks.height]).toEqual([960, 384])
  })

  it('этапа без узла на карте нет; без подписи — граница есть, а подписи нет', () => {
    const layout = { ...laid([point('1', 'a')], { '1': 2 }), texts: [] }
    const marks = stageMarks(layout, [
      { id: 'a', name: 'Обращение', from: '1' },
      { id: 'b', name: 'Потом', from: '9' },
    ])

    expect(marks.list).toEqual([{ id: 'a', name: 'Обращение', x: 40, label: null }])
  })

  it('на настоящей раскладке граница первого этапа — граница карты', () => {
    const map = makeMap({
      nodes: [point('1', 'a'), point('2', 'a')],
      links: [flow('1', '2')],
      stages: [
        { id: 'a', name: 'Обращение', from: '1' },
        { id: 'b', name: 'Запись', from: '2' },
      ],
    })
    const marks = stageMarks(
      layoutMap(map, (key) => sizeOf(key)),
      buildModel(map).stages,
    )

    expect(marks.list.map(({ id }) => id)).toEqual(['a', 'b'])
    expect(marks.list[0]?.x).toBe(marks.first)
    expect(marks.list[1]?.x).toBeGreaterThan(marks.first)
  })
})

// Два этапа: граница первого — у края карты, второго — на 300 px; подписи — 220 px шириной и 44 px высотой (кегль 35,2).
const MARKS: StageMarks = {
  list: [
    { id: 'a', name: 'Обращение', x: 40, label: [40, 14, 260, 58] },
    { id: 'b', name: 'Запись', x: 300, label: [300, 14, 520, 58] },
  ],
  first: 40,
  width: 800,
  height: 400,
}
const AT = { x: 1000, y: 500, zoom: 1 }
const view = (left: number, top: number, width = 900, height = 600) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
})

describe('полоса этапов', () => {
  it('отрезок — от границы до следующей, последний — до края карты; граница у начала карты не рисуется', () => {
    expect(bandCuts(MARKS, { x: 1000, y: 500, zoom: 0.5 })).toEqual([
      { id: 'a', name: 'Обращение', x0: 1020, x1: 1150, edge: false },
      { id: 'b', name: 'Запись', x0: 1150, x1: 1400, edge: true },
    ])
    const later = { ...MARKS, list: [{ id: 'b', name: 'Запись', x: 300, label: null }] }
    expect(bandCuts(later, AT)).toEqual([
      { id: 'b', name: 'Запись', x0: 1300, x1: 1800, edge: true },
    ])
  })

  it('подписи этапов в окне читаются — полосы нет', () => {
    expect(stageBand(MARKS, AT, view(960, 450))).toEqual({ on: false, show: [false, false] })
  })

  it('подписи ушли за верх окна — полоса видна, в ней оба имени', () => {
    expect(stageBand(MARKS, AT, view(960, 600))).toEqual({ on: true, show: [true, true] })
  })

  it('подпись у самого верха окна читается — полосы нет: она закрыла бы подпись наполовину', () => {
    expect(stageBand(MARKS, AT, view(960, 500))).toEqual({ on: false, show: [true, true] })
  })

  it('мелкая подпись не читается: мельче 10 px — полоса видна, а 10 px ещё читаются', () => {
    const small = { x: 1000, y: 500, zoom: 0.28 }
    expect(stageBand(MARKS, small, view(960, 450))).toEqual({ on: true, show: [true, true] })
    const enough = { x: 1000, y: 500, zoom: (1.25 * 10) / 44 }
    expect(stageBand(MARKS, enough, view(960, 450)).on).toBe(false)
  })

  it('подпись наполовину за краем окна не читается; отрезок, видный меньше чем на 24 px, — без имени', () => {
    // Окно — с 1100 px: подпись первого этапа обрезана слева; от второго видно 1300…1310 — 10 px.
    expect(stageBand(MARKS, AT, view(1100, 450, 210, 600))).toEqual({
      on: true,
      show: [true, false],
    })
    // От первого этапа видно 1290…1300 — тоже 10 px: имени нет ни у кого, и полосы нет.
    expect(stageBand(MARKS, AT, view(1290, 450, 10, 600))).toEqual({
      on: false,
      show: [false, false],
    })
  })
})
