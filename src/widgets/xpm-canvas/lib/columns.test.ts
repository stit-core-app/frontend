import type { XpmMap } from '@/entities/xpm-map'
import { event, flow, makeMap, point, touch } from '../testing'
import { layoutColumns } from './columns'
import { buildModel } from './model'

const columnsOf = (map: XpmMap) => Object.fromEntries(layoutColumns(buildModel(map)))

it('узел правее всех, из кого в него входит ток', () => {
  const map = makeMap({
    nodes: [point('1'), point('2'), point('3', 'b'), point('4')],
    links: [flow('1', '2'), flow('2', '4'), flow('1', '3'), flow('3', '4')],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 1, 3: 1, 4: 2 })
})

it('возврат столбцы не двигает', () => {
  const map = makeMap({
    nodes: [point('1'), point('2')],
    links: [flow('1', '2'), flow('2', '1', { back: true })],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 1 })
})

it('взаимодействие без задержки держит концы в одном столбце, с задержкой — получатель правее', () => {
  const map = makeMap({
    nodes: [point('1'), point('2'), point('3', 'b'), point('4', 'c')],
    links: [flow('1', '2'), touch('3', '2'), touch('3', '4', { delay: { time: 'сутки' } })],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 1, 3: 1, 4: 2 })
})

it('at — самый левый допустимый столбец; пустые столбцы схлопываются', () => {
  const map = makeMap({
    nodes: [point('1'), point('2', 'a', { at: 7 }), point('3', 'b', { at: 4 })],
    links: [flow('1', '2')],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 3: 1, 2: 2 })
})

it('два узла одного ряда не делят столбец: второй уходит вправо вместе с теми, кто за ним', () => {
  const map = makeMap({
    nodes: [point('1'), point('2'), point('3')],
    links: [flow('2', '3')],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 1, 3: 2 })
})

it('взаимодействие не проходит сквозь чужой знак: знак между дорожками уходит вправо', () => {
  const map = makeMap({
    nodes: [point('1'), point('2', 'c'), point('3', 'b')],
    links: [touch('1', '2')],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 0, 3: 1 })
})

it('трое в одной ситуации остаются в одном столбце', () => {
  const map = makeMap({
    nodes: [point('1'), point('2', 'b'), point('3', 'c')],
    links: [touch('1', '2'), touch('2', '3'), touch('1', '3')],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 0, 3: 0 })
})

it('событие коридора правее его начала; веха столбца не занимает', () => {
  const map = makeMap({
    nodes: [
      point('1'),
      event('С1', 'a', { role: 'веха', attach: '1' }),
      event('С2', 'b', { role: 'управляющее' }),
      point('2', 'b'),
    ],
    links: [flow('С2', '2')],
    corridors: [{ id: 'k1', from: 'С1', event: 'С2' }],
  })

  expect(columnsOf(map)).toEqual({ 1: 0, 2: 1 })
})

describe('карта с ошибкой в данных раскладывается', () => {
  it('ток по кругу без отметки: линия к узлу, который раньше по ходу карты, — возврат', () => {
    const model = buildModel(
      makeMap({
        nodes: [point('1'), point('2'), point('3')],
        links: [flow('1', '2'), flow('2', '3'), flow('3', '1')],
      }),
    )

    expect(Object.fromEntries(layoutColumns(model))).toEqual({ 1: 0, 2: 1, 3: 2 })
    expect(model.wires.map((wire) => wire.back)).toEqual([false, false, true])
  })

  it('круг через взаимодействие и веху — тоже возврат', () => {
    const model = buildModel(
      makeMap({
        nodes: [
          point('1'),
          event('С1', 'a', { role: 'веха', attach: '1' }),
          event('С2', 'b', { role: 'управляющее' }),
          point('2', 'b'),
          point('3'),
        ],
        links: [flow('1', '3'), touch('2', '3'), flow('С2', '2'), flow('3', '1')],
        corridors: [{ id: 'k1', from: 'С1', event: 'С2' }],
      }),
    )

    layoutColumns(model)

    expect(model.wires.filter((wire) => wire.back)).toMatchObject([{ from: '3', to: '1' }])
  })

  it('два узла одного ряда с общим собеседником: второе взаимодействие — наклонное', () => {
    const model = buildModel(
      makeMap({
        nodes: [point('1'), point('2'), point('3', 'b')],
        links: [touch('1', '3'), touch('2', '3')],
      }),
    )

    expect(Object.fromEntries(layoutColumns(model))).toEqual({ 1: 0, 2: 1, 3: 0 })
    expect(model.wires.map((wire) => wire.slant)).toEqual([false, true])
  })

  it('ток и взаимодействие одной пары несовместимы: ошибка называет узлы', () => {
    const map = makeMap({
      nodes: [point('1'), point('2', 'b')],
      links: [flow('1', '2'), touch('1', '2')],
    })

    expect(() => columnsOf(map)).toThrow('ток ходит по кругу: 1 → 2')
  })
})
