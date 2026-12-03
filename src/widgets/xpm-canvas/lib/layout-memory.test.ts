import type { XpmMap } from '@/entities/xpm-map'
import { flow, makeMap, point } from '../testing'
import type { Size } from './geometry'
import { layoutMap } from './layout'
import { layoutKey, pack, remember, remembered, unpack } from './layout-memory'
import { buildModel } from './model'

const MAP = makeMap({ nodes: [point('1'), point('2', 'b')], links: [flow('1', '2')] })
const SIZES = new Map<string, Size>([['label:1', [6, 1.5]]])
const key = (map: XpmMap, sizes = SIZES) => layoutKey(map, sizes, 'details')

describe('ключ раскладки', () => {
  it('у той же карты, тех же размеров и вида — тот же', () => {
    expect(layoutKey(structuredClone(MAP), new Map(SIZES), 'details')).toBe(key(MAP))
  })

  it('паспорт, легенда и ссылки со статусом формулировки его не меняют', () => {
    const claim = { state: 'допущение', by: 'агент', at: '2026-12-01', origin: 'агент' } as const
    const refs = [{ ref: 'ajtbd:job:x', rel: 'служит', claim } as const]
    const edited: XpmMap = {
      ...MAP,
      map: { ...MAP.map, name: 'Другая карта', refs },
      legend: [{ sign: 'круг', meaning: 'точка' }],
      lanes: MAP.lanes.map((lane) => ({ ...lane, refs })),
      nodes: MAP.nodes.map((node) => ({ ...node, refs })),
    }

    expect(key(edited)).toBe(key(MAP))
  })

  it('узлы, линии, размеры текстов и вид — меняют', () => {
    const keys = [
      key(MAP),
      key({ ...MAP, nodes: MAP.nodes.map((node) => ({ ...node, name: 'Другое имя' })) }),
      key({ ...MAP, links: [] }),
      key(MAP, new Map<string, Size>([['label:1', [6, 2]]])),
      layoutKey(MAP, SIZES, 'overview'),
    ]

    expect(new Set(keys).size).toBe(keys.length)
  })

  it('ключ другого вида той же карты и тех же размеров — без второго прохода по карте', () => {
    const text = vi.spyOn(JSON, 'stringify')
    const sizes = new Map(SIZES)

    const [details, overview] = [
      layoutKey(MAP, sizes, 'details'),
      layoutKey(MAP, sizes, 'overview'),
    ]

    expect(text).toHaveBeenCalledOnce()
    expect(details).not.toBe(overview)
    vi.restoreAllMocks()
    // та же карта, другие размеры — другой ключ
    expect(layoutKey(MAP, new Map<string, Size>([['label:1', [6, 2]]]), 'details')).not.toBe(
      details,
    )
  })
})

it('раскладка без узлов карты: узлы возвращает модель — та же раскладка, узлы — модели', () => {
  const layout = layoutMap(MAP, () => [2, 1])
  const model = buildModel(MAP)
  const back = unpack(pack(layout), model)

  expect(pack(layout).nodes[0]).toEqual({
    id: '1',
    x: layout.nodes[0]?.x,
    y: layout.nodes[0]?.y,
    strip: null,
  })
  expect(back).toEqual(layout)
  expect(back.nodes[0]?.node).toBe(model.nodes.get('1'))
})

it('память вкладки держит 24 раскладки: первой уходит та, к которой дольше не обращались', () => {
  const layout = pack(layoutMap(MAP, () => [2, 1]))
  for (let index = 0; index < 24; index += 1) remember(`память ${index}`, layout)
  remembered('память 0')
  remember('память 24', layout)

  expect(remembered('память 0')).toBe(layout)
  expect(remembered('память 1')).toBeUndefined()
  expect(remembered('память 2')).toBe(layout)
  expect(remembered('память 24')).toBe(layout)
})
