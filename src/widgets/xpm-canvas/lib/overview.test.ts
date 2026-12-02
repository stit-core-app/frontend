import type { XpmMap } from '@/entities/xpm-map'
import { event, flow, lane, makeMap, point, sizeOf, touch, trigger } from '../testing'
import type { Size } from './geometry'
import { type Level, layoutMap } from './layout'

type Laid = ReturnType<typeof layoutMap>

const layOut = (map: XpmMap, level: Level, sizes: Record<string, Size> = {}) =>
  layoutMap(map, (key) => sizeOf(key, sizes), level)

const xOf = (layout: Laid, id: string) =>
  layout.nodes.find(({ node }) => node.id === id)?.x ?? Number.NaN

// Шаги между осями знаков слева направо, без хвоста двоичных дробей.
const steps = (layout: Laid, ids: readonly string[]) =>
  ids
    .slice(1)
    .map((id, index) => Number((xOf(layout, id) - xOf(layout, ids[index] ?? '')).toFixed(4)))

const widthOf = (layout: Laid, kind: string) => {
  const box = layout.texts.find((text) => text.kind === kind)?.box
  return box && Number((box[2] - box[0]).toFixed(4))
}

const chain = (ids: readonly string[]) =>
  makeMap({
    lanes: [lane('a')],
    nodes: ids.map((id) => point(id)),
    links: ids.slice(1).map((id, index) => flow(ids[index] ?? '', id)),
  })

describe('общий вид без подробностей', () => {
  it('подписи — имя и плашки; шаг столбцов ровный: по самому широкому столбцу и не меньше 6 d', () => {
    const ids = ['1', '2', '3', '4']
    const map = chain(ids)

    expect(layOut(map, 'overview').level).toBe('overview')
    expect(layOut(map, 'details').level).toBe('details')
    expect(steps(layOut(map, 'overview'), ids)).toEqual([6, 6, 6])
    expect(steps(layOut(map, 'overview', { 'brief:2': [5.6, 1.25] }), ids)).toEqual([7, 7, 7])
    expect(steps(layOut(map, 'details', { 'brief:2': [5.6, 1.25] }), ids)).toEqual([9, 9, 9])
  })

  it('шире шаг только за триггером с таблицей решений, остальные шаги ровные', () => {
    const table = { columns: ['Что'], rows: [{ cells: ['да'], to: '3' }] }
    const map = makeMap({
      lanes: [lane('a')],
      nodes: [point('1'), trigger('Т1', 'a', { table }), point('3'), point('4')],
      links: [flow('1', 'Т1'), flow('3', '4')],
    })
    const [before, after, last] = steps(layOut(map, 'overview', { 'brief:Т1': [12, 4] }), [
      '1',
      'Т1',
      '3',
      '4',
    ])

    expect(last).toBe(before)
    expect(after).toBeGreaterThan(Number(before))
  })

  it('без уточнений и блоков дорожка ниже, а порядок знаков тот же', () => {
    const map = makeMap({
      lanes: [lane('a'), lane('b')],
      nodes: [point('1'), point('2'), point('3', 'b'), point('4', 'b')],
      links: [flow('1', '2'), flow('1', '3'), flow('3', '4')],
    })
    const sizes = { label: [6, 4] as const }
    const details = layOut(map, 'details', sizes)
    const overview = layOut(map, 'overview', sizes)
    const height = ({ lanes: [first] }: Laid) => (first?.bottom ?? 0) - (first?.top ?? 0)
    const order = ({ nodes }: Laid) =>
      nodes.toSorted((a, b) => a.x - b.x || a.y - b.y).map(({ node }) => node.id)

    expect(height(overview)).toBeLessThan(height(details))
    expect(order(overview)).toEqual(order(details))
    expect(overview.width).toBeLessThan(details.width)
  })

  it('подписи линий, веток, каналов, задержек и зон — в обоих видах; имён рядов и заметок коридоров без подробностей нет', () => {
    const map = makeMap({
      lanes: [lane('a', { rows: [{ id: 'r1', name: 'САЙТ' }] }), lane('b')],
      nodes: [
        trigger('Т1'),
        point('1'),
        point('2'),
        point('3', 'b'),
        point('4', 'b'),
        event('С1', 'a', { role: 'веха', attach: '1' }),
        event('С2', 'b'),
      ],
      links: [
        flow('Т1', '1', { label: 'да' }),
        flow('1', '2', { label: 'потом' }),
        touch('2', '3', { channel: 'mail', delay: { time: 'сутки', reason: 'письма раз в день' } }),
        flow('С2', '4'),
      ],
      zones: [{ id: 'z1', kind: 'серая зона', from: '1', to: '2', note: 'Кто вносит?' }],
      corridors: [{ id: 'k1', from: 'С1', event: 'С2', note: 'Заметка' }],
      channels: [{ id: 'mail', name: 'Почта' }],
    })
    const sizes = { 'zone-name:z1': [3, 0.75] as const }
    const details = layOut(map, 'details', sizes)
    const overview = layOut(map, 'overview', sizes)
    const kinds = ({ texts }: Laid) => [...new Set(texts.map(({ kind }) => kind))].sort()

    expect(kinds(details)).toEqual([
      'branch',
      'channel',
      'corridor',
      'delay',
      'line',
      'row',
      'zone',
    ])
    expect(kinds(overview)).toEqual(['branch', 'channel', 'delay', 'line', 'zone'])
    // у задержки без подробностей — только время, у зоны — только имя
    expect([widthOf(details, 'delay'), widthOf(overview, 'delay')]).toEqual([4, 2])
    expect([widthOf(details, 'zone'), widthOf(overview, 'zone')]).toEqual([6, 3])
  })

  it('канал, который уже назван в подписи линии, без подробностей не подписан', () => {
    const map = makeMap({
      lanes: [lane('a'), lane('b')],
      nodes: [point('1'), point('2', 'b'), point('3'), point('4', 'b')],
      links: [
        flow('1', '2', { channel: 'courier', label: 'курьер раз в день' }),
        touch('3', '4', { channel: 'sms', label: 'подтверждение' }),
      ],
      channels: [
        { id: 'courier', name: 'Курьер' },
        { id: 'sms', name: 'СМС' },
      ],
    })
    const channels = (level: Level) =>
      layOut(map, level)
        .texts.filter(({ kind }) => kind === 'channel')
        .map(({ key }) => key)

    expect(channels('details')).toEqual(['0', '1'])
    expect(channels('overview')).toEqual(['1'])
  })

  it('заметка коридора без подробностей места в ряду вех не держит', () => {
    const parts = {
      nodes: [
        point('1'),
        point('2', 'b'),
        event('С1', 'a', { role: 'веха', attach: '1' }),
        event('С2', 'b'),
      ],
      links: [flow('С2', '2')],
    }
    const top = (note: string, level: Level) =>
      layOut(
        makeMap({
          ...parts,
          corridors: [{ id: 'k1', from: 'С1', event: 'С2', ...(note ? { note } : {}) }],
        }),
        level,
      ).lanes[0]?.top

    expect(top('Заметка', 'overview')).toBe(top('', 'overview'))
    expect(top('Заметка', 'details')).toBeGreaterThan(Number(top('', 'details')))
  })
})
