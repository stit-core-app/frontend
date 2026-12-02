import type { XpmMap } from '@/entities/xpm-map'
import { layoutMap, type MapLayout } from '../lib/layout'
import { event, flow, makeMap, point, sizeOf, touch, trigger } from '../testing'
import { momentSlice, placeNotes, type Rect } from './slice'
import { stageMarks } from './stages'

// Раскладка с узлами в заданных местах — середина знака в d — и коридорами там, где их задал тест.
function laid(
  map: XpmMap,
  places: Record<string, [number, number]>,
  corridors: MapLayout['corridors'] = [],
) {
  const layout = layoutMap(map, (key) => sizeOf(key))
  return {
    ...layout,
    nodes: layout.nodes.map((place) => {
      const [x, y] = places[place.node.id] ?? [place.x, place.y]
      return { ...place, x, y }
    }),
    corridors,
  }
}

const NO_STAGES = { list: [], first: 0, width: 0, height: 0 }

describe('срез момента', () => {
  it('знаки столбца — с подписью связи: одновременно — сильное кольцо, иначе — слабое; дальний столбец не в срезе', () => {
    const map = makeMap({
      nodes: [
        point('1', 'a'),
        point('2', 'b'),
        trigger('3', 'c'),
        point('4', 'a'),
        point('5', 'b'),
      ],
      links: [touch('1', '2', { direction: 'синхронное' }), flow('1', '3'), flow('1', '4')],
    })
    // 5 — на 0,8 d от середины выбранного: в полосе столбца, но уже не в его столбце.
    const layout = laid(map, {
      '1': [4, 2],
      '2': [4.4, 6],
      '3': [3.5, 10],
      '4': [8, 2],
      '5': [4.8, 14],
    })

    expect(momentSlice(map, layout, NO_STAGES, '1')).toEqual({
      x0: (4 - 0.9) * 32,
      x1: (4 + 0.9) * 32,
      window: false,
      depth: layout.height * 32,
      tag: '',
      rings: [
        { id: '1', x: 128, y: 64, kind: 'sel', note: '', full: '' },
        { id: '2', x: 4.4 * 32, y: 192, kind: 'strong', note: 'одновременно — встреча', full: '' },
        {
          id: '3',
          x: 112,
          y: 320,
          kind: 'weak',
          note: 'тот же столбец — по порядку',
          full: 'тот же столбец — по порядку: «Точка 1» → «Точка 3»',
        },
      ],
      stage: null,
    })
  })

  it('у кольца — краткая строка без номеров, полная — с именами узлов: передача и веха', () => {
    const map = makeMap({
      nodes: [point('1', 'a'), point('2', 'b'), event('С1', 'c', { attach: '1' })],
      links: [touch('2', '1')],
    })
    const layout = laid(map, { '1': [4, 2], '2': [4, 6], С1: [4.2, 10] })

    expect(
      momentSlice(map, layout, NO_STAGES, '1')?.rings.map(({ note, full }) => [note, full]),
    ).toEqual([
      ['', ''],
      ['одновременно — передача', 'одновременно — передача: «Точка 2» → «Точка 1»'],
      ['одновременно — веха', 'одновременно — веха по итогу «Точка 1»'],
    ])
  })

  it('этап среза — последний, чья граница не правее знака', () => {
    const map = makeMap({
      nodes: [point('1', 'a'), point('2', 'a'), point('3', 'a')],
      links: [flow('1', '2'), flow('2', '3')],
      stages: [
        { id: 'э1', name: 'Обращение', from: '1' },
        { id: 'э2', name: 'Запись', from: '2' },
      ],
    })
    const layout = laid(map, { '1': [2, 2], '2': [6, 2], '3': [10, 2] })
    const stages = stageMarks(layout, [
      { id: 'э1', name: 'Обращение', from: '1' },
      { id: 'э2', name: 'Запись', from: '2' },
    ])

    expect(momentSlice(map, layout, stages, '3')?.stage).toBe('э2')
    expect(momentSlice(map, layout, stages, '1')?.stage).toBe('э1')
  })

  it('коридор над столбцом — его фоновые точки в кольце «фоном»; выбран фон — окно коридора с ярлыком', () => {
    const map = makeMap({
      nodes: [
        event('С1', 'a'),
        point('1', 'a'),
        event('С2', 'a'),
        event('С3', 'b'),
        point('8', 'b'),
        point('20', 'a'),
      ],
      links: [flow('С1', '1'), flow('1', 'С2'), flow('С3', '8')],
      corridors: [{ id: 'k1', from: 'С1', to: 'С2', event: 'С3' }],
    })
    const layout = laid(
      map,
      { С1: [1, 2], '1': [6, 2], С2: [11, 2], '8': [9, 6], С3: [6.2, 6], '20': [16, 2] },
      [{ id: 'k1', x0: 2, x1: 12, y: 5, open: false }],
    )

    expect(momentSlice(map, layout, NO_STAGES, '1')?.rings.slice(1)).toEqual([
      {
        id: '8',
        x: 288,
        y: 192,
        kind: 'bg',
        note: 'фоном: в любой момент от «Точка С1» до «Точка С2»',
        full: '',
      },
    ])
    expect(momentSlice(map, layout, NO_STAGES, '8')).toMatchObject({
      x0: (2 - 0.9) * 32,
      x1: (12 + 0.9) * 32,
      window: true,
      tag: 'фоном: от «Точка С1» до «Точка С2»',
      rings: [{ id: '8', kind: 'sel', note: '' }],
    })
    // столбец вне коридора — фона в срезе нет
    expect(momentSlice(map, layout, NO_STAGES, '20')?.rings.map(({ id }) => id)).toEqual(['20'])
    // раскладка поставила фоновую точку вне окна коридора — слова окна и у самого знака
    const aside = { ...layout, corridors: [{ id: 'k1', x0: 10, x1: 12, y: 5, open: false }] }
    expect(momentSlice(map, aside, NO_STAGES, '8')?.rings[0]?.note).toBe(
      'фоном: от «Точка С1» до «Точка С2»',
    )
  })

  it('узла нет на карте — среза нет', () => {
    const map = makeMap({ nodes: [point('1', 'a')] })

    expect(momentSlice(map, laid(map, {}), NO_STAGES, '9')).toBeNull()
  })
})

describe('места подписей у колец', () => {
  // Кольцо — у середины знака на 320 × 320 px карты; карта — на 1600 × 1000 px окна, масштаб 1.
  const AT = { x: 1600, y: 1000, zoom: 1 }
  const WIDE = { left: 0, right: 10_000 }
  const ring = (id: string, x = 320, y = 320) => ({
    id,
    x,
    y,
    kind: 'strong' as const,
    note: 'одновременно — встреча',
    full: '',
  })
  const SIZE = { w: 100, h: 18 }

  it('место свободно — подпись справа сверху: на 0,95 d вбок, низом на 0,75 d над серединой знака', () => {
    expect(placeNotes([ring('1')], [SIZE], [], WIDE, AT)).toEqual([
      { x: 320 + 30.4, dx: 0, y: 320 - 24, dy: -18 },
    ])
  })

  it('справа сверху текст листа — слева сверху; занято и там — над помехой, а потом снизу', () => {
    const right: Rect = [355, 280, 400, 295]
    const left: Rect = [200, 280, 285, 295]
    expect(placeNotes([ring('1')], [SIZE], [right], WIDE, AT)[0]).toEqual({
      x: 320 - 30.4,
      dx: -100,
      y: 296,
      dy: -18,
    })
    expect(placeNotes([ring('1')], [SIZE], [right, left], WIDE, AT)[0]).toEqual({
      x: 350.4,
      dx: 0,
      y: 280,
      dy: -20,
    })
    // помеха высокая: поднять больше чем на 1,25 d нельзя — подпись идёт под знак
    const tall: Rect = [180, 200, 460, 295]
    expect(placeNotes([ring('1')], [SIZE], [tall], WIDE, AT)[0]).toEqual({
      x: 350.4,
      dx: 0,
      y: 344,
      dy: 0,
    })
  })

  it('подписи не закрывают друг друга', () => {
    const spots = placeNotes([ring('1'), ring('2', 330, 320)], [SIZE, SIZE], [], WIDE, AT)
    expect(spots[1]).toEqual({ x: 330 - 30.4, dx: -100, y: 296, dy: -18 })
  })

  it('места нет нигде — подписи нет; у знака без подписи места не ищут', () => {
    const all: Rect = [0, 0, 1000, 1000]
    expect(placeNotes([ring('1'), ring('2')], [SIZE, null], [all], WIDE, AT)).toEqual([null, null])
  })

  it('в масштабе место подписи меряется на экране: на 50 % правый край окна ей уже не мешает', () => {
    const view = { left: 0, right: 2000 }
    expect(placeNotes([ring('1')], [SIZE], [], view, AT)[0]).toMatchObject({ dx: -100 })
    expect(placeNotes([ring('1')], [SIZE], [], view, { ...AT, zoom: 0.5 })[0]).toMatchObject({
      dx: 0,
    })
  })
})
