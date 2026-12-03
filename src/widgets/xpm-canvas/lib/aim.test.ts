import { makeMap, point, sizeOf } from '../testing'
import {
  type FoldPlan,
  type FoldTo,
  foldAim,
  foldPlan,
  heldNode,
  type Seen,
  startAim,
  type Tags,
  tagField,
  tagWant,
  wholeAim,
} from './aim'
import { layoutMap } from './layout'

// Окно 1000 × 600 px, у низа — поле 24, как у других краёв.
const SEEN: Seen = { width: 1000, height: 600, low: 24 }
// Имя дорожки — 14 px на 100 %: мельче 10 px оно при масштабе меньше 10/14.
const NAMES: Tags = { w: 0, px: 14, col: 180 }
const TAGS: Tags = { w: 120, px: 14, col: 180 }

// count дорожек по 160 px; первая — с 64 px: над ней этапы.
const lanes = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    top: 64 + 160 * index,
    bottom: 224 + 160 * index,
  }))

const overview = (more: Partial<FoldTo>): FoldTo => ({
  level: 'overview',
  size: { width: 3000, height: 1700 },
  lanes: lanes(10),
  at: { x: 1500, y: 944 },
  lane: 5,
  ...more,
})

describe('поле под ярлычки дорожек', () => {
  it('имена не прочитать — ярлычку нужно место левее столбца имён; прочитать — места не нужно', () => {
    expect(tagWant(TAGS, 0.5)).toBe(120 - 90 + 4)
    expect(tagWant(TAGS, 0.75)).toBe(0)
    expect(tagWant(NAMES, 0.5)).toBe(0)
  })

  it('карте посередине места хватает — поле прежнее; нет — ровно под ярлычки, масштаб мельче', () => {
    expect(tagField(1000, 976, 1, 24, TAGS)).toBe(24)
    const field = tagField(2000, 976, 1, 24, TAGS)
    const zoom = (976 - field) / 2000
    expect(field).toBeGreaterThan(24)
    expect(field).toBeGreaterThanOrEqual(tagWant(TAGS, zoom) - 0.25)
  })
})

describe('первый вид', () => {
  // Окно 1000 × 800: под картой 752 px, шесть дорожек с этапами — 1024 px на 100 %.
  const TALL: Seen = { width: 1000, height: 800, low: 24 }

  it('шесть дорожек с первой и ряд этапов над ними — на экране; начало карты — в углу с полем 24', () => {
    expect(startAim(TALL, NAMES, lanes(10), 0)).toEqual({
      zoom: 752 / 1024,
      edge: { x: 24, y: 24 },
    })
  })

  it('не крупнее 75 %; над картой — место под подсказку', () => {
    expect(startAim({ ...TALL, height: 1300 }, NAMES, lanes(10), 100)).toEqual({
      zoom: 0.75,
      edge: { x: 24, y: 124 },
    })
    expect(startAim(TALL, NAMES, [], 60)).toEqual({ zoom: 0.75, edge: { x: 24, y: 84 } })
  })

  it('окно ещё без размера — 75 %', () => {
    expect(startAim({ width: 0, height: 0, low: 24 }, NAMES, lanes(10), 0)).toEqual({
      zoom: 0.75,
      edge: { x: 24, y: 24 },
    })
  })

  it('имена дорожек не мельче 10 px: дорожек на экране меньше, но не меньше четырёх', () => {
    const { zoom } = startAim(SEEN, NAMES, lanes(10), 0)
    expect(zoom * 14).toBeCloseTo(10)
    expect(704 * zoom).toBeLessThanOrEqual(552)
    const low = startAim({ ...SEEN, height: 500 }, NAMES, lanes(10), 0)
    expect(low.zoom).toBeCloseTo(452 / 704)
  })

  it('у карты меньше шести дорожек — масштаб тот же, что у карты с шестью', () => {
    expect(startAim(TALL, NAMES, lanes(3), 0)).toEqual(startAim(TALL, NAMES, lanes(6), 0))
  })

  it('имён в столбце не прочитать — слева место под ярлычки', () => {
    const tags = { w: 200, px: 14, col: 180 }
    const { zoom, edge } = startAim({ ...SEEN, height: 500 }, tags, lanes(10), 0)
    expect(edge).toEqual({ x: 200 - 180 * zoom + 4, y: 24 })
  })
})

describe('«Вся карта»', () => {
  it('без островка и ярлычков — поле 24 со всех сторон, не крупнее 100 %', () => {
    expect(wholeAim(SEEN, { width: 2000, height: 1000 }, NAMES)).toEqual({
      zoom: 0.476,
      edge: { x: 24, y: 62 },
    })
    expect(wholeAim(SEEN, { width: 400, height: 200 }, NAMES)).toEqual({
      zoom: 1,
      edge: { x: 300, y: 200 },
    })
  })

  it('островок занимает низ — карта целиком выше него', () => {
    const { zoom, edge } = wholeAim({ ...SEEN, low: 120 }, { width: 1000, height: 1000 }, NAMES)
    expect(edge.y).toBe(24)
    expect(edge.y + 1000 * zoom).toBeCloseTo(600 - 120)
  })

  it('имён в столбце не прочитать — слева место под ярлычки, и они не заходят дальше столбца имён', () => {
    const { zoom, edge } = wholeAim(SEEN, { width: 2000, height: 1000 }, TAGS)
    expect(edge.x).toBeGreaterThan(24)
    expect(edge.x).toBeGreaterThanOrEqual(tagWant(TAGS, zoom) - 0.25)
    expect(edge.x + 2000 * zoom).toBeLessThanOrEqual(976 + 1e-9)
  })

  it('не помещается и в самом мелком масштабе — видно её начало', () => {
    expect(wholeAim(SEEN, { width: 20000, height: 1000 }, NAMES)).toEqual({
      zoom: 0.1,
      edge: { x: 24, y: 24 + (552 - 100) / 2 },
    })
  })
})

describe('смена вида', () => {
  const from = { p: { x: 500, y: 300 }, zoom: 0.75, back: null }

  it('подробности вернули, масштаб с тех пор не меняли — он прежний; знак на месте', () => {
    const to = { ...overview({}), level: 'details' as const, at: { x: 1000, y: 600 } }
    expect(foldAim(SEEN, NAMES, { p: { x: 400, y: 300 }, zoom: 0.5, back: 0.75 }, to)).toEqual({
      zoom: 0.75,
      edge: { x: 400 - 750, y: 300 - 450 },
    })
    expect(foldAim(SEEN, NAMES, { p: { x: 400, y: 300 }, zoom: 0.5, back: null }, to).zoom).toBe(
      0.5,
    )
  })

  it('без подробностей на экран встают шесть дорожек подряд с дорожкой знака, у низа — островок', () => {
    const names = { ...NAMES, px: 30 }
    const { zoom, edge } = foldAim({ ...SEEN, low: 48 }, names, from, overview({}))
    expect(zoom).toBeCloseTo((600 - 48 - 24) / 960)
    // дорожка знака целиком на экране, выше островка
    expect(edge.y + 864 * zoom).toBeGreaterThanOrEqual(24 - 1e-9)
    expect(edge.y + 1024 * zoom).toBeLessThanOrEqual(600 - 48 + 1e-9)
  })

  it('у карты меньше шести дорожек — масштаб тот же, что у карты с шестью', () => {
    const names = { ...NAMES, px: 30 }
    const three = overview({ lanes: lanes(3), at: { x: 1500, y: 464 }, lane: 2 })
    expect(foldAim(SEEN, names, from, three).zoom).toBeCloseTo(552 / 960)
  })

  it('имена дорожек не мельче 10 px: дорожек на экране меньше, но не меньше четырёх', () => {
    const { zoom } = foldAim(SEEN, NAMES, from, overview({}))
    expect(zoom).toBeCloseTo(10 / 14)
    const tall = overview({
      lanes: Array.from({ length: 10 }, (_, index) => ({
        top: 64 + 400 * index,
        bottom: 464 + 400 * index,
      })),
      at: { x: 1500, y: 2264 },
    })
    expect(foldAim(SEEN, NAMES, from, tall).zoom).toBeCloseTo(552 / 1600)
  })

  it('вся карта помещается — она целиком посередине, масштаб не крупнее прежнего', () => {
    const small = overview({ size: { width: 1200, height: 500 }, lanes: lanes(3), lane: 1 })
    expect(foldAim(SEEN, { ...NAMES, px: 30 }, from, small)).toEqual({
      zoom: 552 / 960,
      edge: { x: (1000 - 1200 * (552 / 960)) / 2, y: 24 + (552 - 500 * (552 / 960)) / 2 },
    })
  })

  it('масштаб для всей карты мельче не больше чем на десятую и имена читаются — карта целиком', () => {
    const names = { ...NAMES, px: 20 }
    const near = overview({ size: { width: 1000 / 0.55, height: 500 }, lanes: lanes(3), lane: 1 })
    expect(foldAim(SEEN, names, from, near).zoom).toBeCloseTo(0.55)
  })

  it('карта шире окна — знак с именем остаётся под взглядом по ширине', () => {
    const names = { ...NAMES, px: 30 }
    const { zoom, edge } = foldAim(SEEN, names, from, overview({ at: { x: 2000, y: 944 } }))
    expect(edge.x + 2000 * zoom).toBeCloseTo(500)
  })

  it('четыре дорожки, а имена мельче 10 px — левее столбца имён место под ярлычки, знак с именем на экране', () => {
    const tall = overview({
      lanes: Array.from({ length: 10 }, (_, index) => ({
        top: 64 + 400 * index,
        bottom: 464 + 400 * index,
      })),
      at: { x: 1500, y: 2264 },
    })
    const { zoom, edge } = foldAim(SEEN, TAGS, from, tall)
    expect(edge.x).toBeCloseTo(tagWant(TAGS, zoom))
    expect(edge.x + (1500 + 176) * zoom).toBeLessThanOrEqual(1000)
  })

  it('знак с именем помещается и со столбцом имён — карта у левого края окна, имена дорожек видны', () => {
    const names = { ...NAMES, px: 30 }
    expect(foldAim(SEEN, names, from, overview({})).edge.x).toBe(0)
  })
})

describe('план смены вида', () => {
  const map = makeMap({ nodes: [point('1'), point('2', 'b'), point('3', 'c')] })
  const size = (key: string) => sizeOf(key)
  const was = layoutMap(map, size, 'details')
  const next = layoutMap(map, size, 'overview')

  it('знаки — места в прежнем виде и в новом, px на 100 %, и номер дорожки', () => {
    const plan = foldPlan(was, next, true)
    expect(plan).toMatchObject({ level: 'overview', moves: true })
    expect(plan.size).toEqual({ width: next.width * 32, height: next.height * 32 })
    expect(plan.lanes[1]).toEqual({
      top: (next.lanes[1]?.top ?? 0) * 32,
      bottom: (next.lanes[1]?.bottom ?? 0) * 32,
    })
    const second = plan.nodes.find(({ id }) => id === '2')
    const before = was.nodes.find(({ node }) => node.id === '2')
    expect(second).toMatchObject({
      lane: 1,
      from: { x: (before?.x ?? 0) * 32, y: (before?.y ?? 0) * 32 },
    })
    expect(plan.nodes).toHaveLength(3)

    const fewer = { ...was, nodes: was.nodes.filter(({ node }) => node.id !== '3') }
    expect(foldPlan(fewer, next, false).nodes.map(({ id }) => id)).toEqual(['1', '2'])
  })

  // Видимая часть — 1000 × 576 px выше островка: средняя половина — 250…750 по ширине и 144…432 по высоте.
  const node = (id: string, x: number, y: number) => ({
    id,
    from: { x, y },
    to: { x: 0, y: 0 },
    lane: 0,
  })
  const held = (chosen: string | null, nodes: FoldPlan['nodes']) =>
    heldNode({ ...foldPlan(was, next, true), nodes }, SEEN, chosen, (at) => at)?.id ?? null
  const middle = node('m', 480, 300)

  it('выбранный в средней половине видимой части — держим его; без выбора — ближайший к середине', () => {
    expect(held('a', [node('a', 300, 200), middle])).toBe('a')
    expect(held(null, [node('a', 300, 200), middle])).toBe('m')
    expect(held(null, [])).toBeNull()
    // края средней половины — ещё она
    expect(held('a', [node('a', 250, 144), middle])).toBe('a')
    expect(held('a', [node('a', 750, 432), middle])).toBe('a')
  })

  it('выбранный в углу, у края или за краем видимой части — держим ближайший к середине', () => {
    expect(held('a', [node('a', 100, 100), middle])).toBe('m')
    expect(held('a', [node('a', 900, 500), middle])).toBe('m')
    // у края по ширине, по высоте — посередине
    expect(held('a', [node('a', 249, 288), middle])).toBe('m')
    expect(held('a', [node('a', 751, 288), middle])).toBe('m')
    // у края по высоте, по ширине — посередине
    expect(held('a', [node('a', 500, 143), middle])).toBe('m')
    expect(held('a', [node('a', 500, 433), middle])).toBe('m')
    expect(held('a', [node('a', 1500, 300), middle])).toBe('m')
  })
})
