import { event, makeMap, point, touch, trigger } from '../testing'
import { channelMarks, quietMarks, spareChannels } from './marks'
import { buildModel, nodeOf } from './model'

const sides = (model: ReturnType<typeof buildModel>, selected: string | null) =>
  Object.fromEntries(
    [...channelMarks(model, selected)].map(([id, { in: ins, out }]) => [
      id,
      { in: [...ins].sort(), out: [...out].sort() },
    ]),
  )

// Выход A по почте и телефону, вход B по почте: передача — почта. У C нет общих с B каналов выхода и входа, но
// оба работают через сайт. У D каналов нет — передавать нечем. У триггера своих каналов нет: B ему по каналу не
// передаёт, а его вход по почте при выборе встаёт временной плашкой. Событие С принимает звонок A.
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
      event('С', 'b', { channels: ['phone'], in: [{ text: 'звонок', channel: 'phone' }] }),
    ],
    links: [touch('A', 'B'), touch('B', 'C'), touch('B', 'D'), touch('B', 'Т'), touch('A', 'С')],
  }),
)

describe('подсветка каналов при выборе узла', () => {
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

  it('событие и триггер — как точка: их вход и выход горят, у соседей — передача; пустой выбор ничего не подсвечивает', () => {
    expect(sides(MAP, 'Т')).toEqual({ Т: { in: ['mail'], out: [] } })
    expect(sides(MAP, 'С')).toEqual({
      A: { in: [], out: ['phone'] },
      С: { in: ['phone'], out: [] },
    })
    expect(sides(MAP, null)).toEqual({})
    expect(sides(MAP, 'нет')).toEqual({})
  })
})

it('временные плашки узла — каналы входа и выхода, которых нет среди его каналов', () => {
  expect(spareChannels(nodeOf(MAP, 'A'))).toEqual([])
  expect(spareChannels(nodeOf(MAP, 'C'))).toEqual(['paper'])
  expect(spareChannels(nodeOf(MAP, 'Т'))).toEqual(['mail'])
})

it('тихие знаки узла — каналы его входа и выхода, без соседей', () => {
  const { in: ins, out } = quietMarks(nodeOf(MAP, 'B'))
  expect([[...ins], [...out]]).toEqual([['mail'], ['site']])
  expect([...quietMarks(nodeOf(MAP, 'D')).in]).toEqual([])
})
