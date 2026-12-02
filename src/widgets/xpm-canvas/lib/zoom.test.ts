import {
  easeStandard,
  fitZoom,
  mapPointAt,
  scrollFor,
  wheelZoom,
  zoomPercent,
  zoomStep,
} from './zoom'

describe('ступени масштаба', () => {
  it.each([
    [0.75, 1, 1],
    [0.8, 1, 1],
    [1, 1, 1.5],
    [0.75, -1, 0.5],
    [0.8, -1, 0.75],
    [0.1, 1, 0.25],
  ] as const)('от %s в сторону %s — %s', (zoom, direction, next) => {
    expect(zoomStep(zoom, direction)).toBe(next)
  })

  it('у пределов масштаб стоит: 10 % и 200 %', () => {
    expect(zoomStep(2, 1)).toBe(2)
    expect(zoomStep(0.1, -1)).toBe(0.1)
  })

  it('масштаб показывается целыми процентами', () => {
    expect(zoomPercent(0.67)).toBe(67)
    expect(zoomPercent(0.3333)).toBe(33)
  })
})

it('движение масштаба — по кривой ДС: разгон и долгое замедление к концу', () => {
  const path = [-0.1, 0, 0.25, 0.5, 0.75, 1, 1.1].map((time) => easeStandard(time))
  expect(path.map((share) => Math.round(share * 1000) / 1000)).toEqual([
    0, 0, 0.237, 0.776, 0.959, 1, 1,
  ])
})

describe('колесо с Ctrl', () => {
  it('от себя — ближе, на себя — дальше', () => {
    expect(wheelZoom(1, -100)).toBeCloseTo(1.2214)
    expect(wheelZoom(1, 100)).toBeCloseTo(0.8187)
  })

  it('за пределы не выходит', () => {
    expect(wheelZoom(1.9, -1000)).toBe(2)
    expect(wheelZoom(0.12, 1000)).toBe(0.1)
  })
})

describe('«Вся карта»', () => {
  it('карта целиком в окне с отступом 24 px по краям', () => {
    expect(fitZoom({ width: 1048, height: 2000 }, { width: 2000, height: 1000 })).toBe(0.5)
    expect(fitZoom({ width: 5000, height: 248 }, { width: 2000, height: 1000 })).toBe(0.2)
  })

  it('не крупнее 100 % и не мельче 10 %', () => {
    expect(fitZoom({ width: 5000, height: 5000 }, { width: 2000, height: 1000 })).toBe(1)
    expect(fitZoom({ width: 100, height: 100 }, { width: 20000, height: 1000 })).toBe(0.1)
  })
})

it('точка карты под курсором остаётся под курсором при смене масштаба', () => {
  const cursor = { x: 300, y: 200 }
  const spot = mapPointAt({ x: 1800, y: 1100 }, cursor, 0.5)

  expect(spot).toEqual({ x: 1000, y: 600 })
  expect(scrollFor(spot, cursor, 1)).toEqual({ x: 2300, y: 1400 })
})
