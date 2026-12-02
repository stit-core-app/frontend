import { makeMap, point, touch, trigger } from '../testing'
import { channelMarks, spareChannels } from './marks'
import { buildModel, nodeOf } from './model'

const sides = (model: ReturnType<typeof buildModel>, selected: string | null) =>
  Object.fromEntries(
    [...channelMarks(model, selected)].map(([id, { in: ins, out }]) => [
      id,
      { in: [...ins].sort(), out: [...out].sort() },
    ]),
  )

// Выход A по почте и телефону, вход B по почте: передача — почта. У C нет общих с B каналов выхода и входа, но
// оба работают через сайт. У D каналов нет — передавать нечем. Вход триггера по почте не горит: каналы горят только
// у точек.
const MAP = buildModel(
  makeMap({
    nodes: [
      point('A', 'a', {
        channels: ['mail', 'phone'],
        out: [
          { text: 'письмо', channel: 'mail' },
          { text: 'звонок', channel: 'phone' },
        ],
      }),
      point('B', 'a', {
        channels: ['mail', 'site'],
        in: [{ text: 'письмо', channel: 'mail' }],
        out: [{ text: 'запись', channel: 'site' }],
      }),
      point('C', 'b', {
        channels: ['site'],
        in: [{ text: 'бланк', channel: 'paper' }],
      }),
      point('D', 'b'),
      trigger('Т', 'a', { in: [{ text: 'письмо', channel: 'mail' }] }),
    ],
    links: [touch('A', 'B'), touch('B', 'C'), touch('B', 'D'), touch('B', 'Т')],
  }),
)

describe('подсветка каналов при выборе точки', () => {
  it('у точки — каналы её входа и выхода, у соседей — каналы передачи по линии; без передачи сосед не горит', () => {
    expect(sides(MAP, 'B')).toEqual({
      A: { in: [], out: ['mail'] },
      B: { in: ['mail'], out: ['site'] },
      C: { in: ['site'], out: [] },
    })
  })

  it('выход и вход без общего канала — передача по каналам, которые есть у обеих точек', () => {
    expect(sides(MAP, 'C')).toEqual({
      B: { in: [], out: ['site'] },
      C: { in: ['paper', 'site'], out: [] },
    })
  })

  it('выбор не точки и пустой выбор ничего не подсвечивают', () => {
    expect(sides(MAP, 'Т')).toEqual({})
    expect(sides(MAP, null)).toEqual({})
    expect(sides(MAP, 'нет')).toEqual({})
  })
})

it('временные плашки точки — каналы входа и выхода, которых нет среди её каналов', () => {
  expect(spareChannels(nodeOf(MAP, 'A'))).toEqual([])
  expect(spareChannels(nodeOf(MAP, 'C'))).toEqual(['paper'])
  expect(spareChannels(nodeOf(MAP, 'Т'))).toEqual([])
})
