import { makeMap } from '../testing'
import { append, need, nth } from './access'
import { clip, half, hits, labelMargin, overlaps, segments } from './geometry'
import { Heap } from './heap'

describe('размеры знаков', () => {
  const nodes = makeMap({
    nodes: [
      { id: '1', type: 'point', lane: 'a', name: 'Точка' },
      { id: '2', type: 'point', lane: 'a', name: 'В разработке', wip: true },
      { id: 'Т1', type: 'trigger', lane: 'a', name: 'Да?' },
      { id: 'С1', type: 'event', lane: 'a', name: 'Пришёл' },
    ],
  }).nodes

  it('точка — d, кольцо «в разработке» — 1,8 d, ромб триггера — 1,7 d, события — 1,2 d', () => {
    expect(nodes.map(half)).toEqual([0.5, 0.9, 0.85, 0.6])
  })

  it('подпись — на 0,25 d ниже знака, а у события в ряду вех — правее, имя вровень с ромбом', () => {
    const [point, , , event] = nodes.map((node) => [
      labelMargin(node, false),
      labelMargin(node, true),
    ])

    expect(point?.[0]).toEqual({ marginTop: 24 })
    expect(event?.[0]).toEqual({ marginTop: 27.2 })
    expect(event?.[1]?.marginLeft).toBe(8)
    expect(event?.[1]?.marginTop).toBeCloseTo(7.2)
  })
})

describe('отрезок и прямоугольник', () => {
  const box = [2, 2, 6, 4] as const

  it.each([
    [
      'насквозь слева направо',
      [
        [0, 3],
        [8, 3],
      ],
      [0.25, 0.75],
    ],
    [
      'насквозь справа налево',
      [
        [8, 3],
        [0, 3],
      ],
      [0.25, 0.75],
    ],
    [
      'сверху внутрь',
      [
        [4, 0],
        [4, 3],
      ],
      [2 / 3, 1],
    ],
    [
      'весь внутри',
      [
        [3, 3],
        [5, 3],
      ],
      [0, 1],
    ],
  ] as const)('%s — доли отрезка внутри', (_, segment, inside) => {
    const found = clip(segment, box)
    expect(found?.[0]).toBeCloseTo(inside[0])
    expect(found?.[1]).toBeCloseTo(inside[1])
  })

  it.each([
    [
      'мимо сверху',
      [
        [0, 1],
        [8, 1],
      ],
    ],
    [
      'мимо справа',
      [
        [7, 0],
        [7, 8],
      ],
    ],
    [
      'не доходит',
      [
        [0, 3],
        [1, 3],
      ],
    ],
    [
      'наискосок мимо угла',
      [
        [0, 3],
        [3, 0],
      ],
    ],
  ] as const)('%s — не пересекает', (_, segment) => {
    expect(clip(segment, box)).toBeNull()
    expect(hits(segment, box)).toBe(false)
  })

  it('поле вокруг прямоугольника ловит отрезок рядом', () => {
    expect(
      hits(
        [
          [0, 1.5],
          [8, 1.5],
        ],
        box,
        0.6,
      ),
    ).toBe(true)
    expect(
      hits(
        [
          [0, 1.5],
          [8, 1.5],
        ],
        box,
        0.4,
      ),
    ).toBe(false)
  })
})

it('прямоугольники накладываются, если общая часть есть по обеим осям', () => {
  expect(overlaps([0, 0, 2, 2], [1, 1, 3, 3])).toBe(true)
  expect(overlaps([0, 0, 2, 2], [2, 0, 4, 2])).toBe(false)
  expect(overlaps([0, 0, 2, 2], [1, 2, 3, 3])).toBe(false)
  expect(overlaps([0, 0, 2, 2], [2.2, 0, 4, 2], 0.3)).toBe(true)
})

it('отрезки ломаной — по порядку точек', () => {
  expect(
    segments([
      [0, 0],
      [1, 0],
      [1, 2],
    ]),
  ).toEqual([
    [
      [0, 0],
      [1, 0],
    ],
    [
      [1, 0],
      [1, 2],
    ],
  ])
})

describe('доступ к данным раскладки', () => {
  it('пустое место — ошибка раскладки', () => {
    expect(() => need(undefined)).toThrow('раскладка карты')
    expect(() => nth([1], 1)).toThrow('раскладка карты')
    expect(nth([1, 2], -1)).toBe(2)
  })

  it('append заводит список и дополняет его', () => {
    const lists = new Map<string, number[]>()
    append(lists, 'а', 1)
    append(lists, 'а', 2, 3)
    expect(lists.get('а')).toEqual([1, 2, 3])
  })
})

describe('очередь с приоритетом', () => {
  it('первым выходит меньший вес, при равных — поставленный раньше', () => {
    const heap = new Heap<string>()
    const weights: [number, string][] = [
      [5, 'д'],
      [1, 'а'],
      [3, 'в'],
      [1, 'б'],
      [4, 'г'],
      [3, 'в2'],
      [9, 'е'],
    ]
    for (const [weight, value] of weights) heap.push(weight, value)

    const order: string[] = []
    for (let item = heap.pop(); item; item = heap.pop()) order.push(`${item.weight}${item.value}`)

    expect(order).toEqual(['1а', '1б', '3в', '3в2', '4г', '5д', '9е'])
    expect(heap.pop()).toBeUndefined()
  })
})
