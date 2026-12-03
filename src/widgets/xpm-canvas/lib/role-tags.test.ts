import { type Rect, roleTags, stickyTop, type TagLane } from './role-tags'

// Окно 1000 × 600 без полосы этапов; ярлычок 120 × 22.
const VIEW: Rect = { l: 0, t: 0, r: 1000, b: 600 }
const tag = (lane: Rect, name: TagLane['name'] = null): TagLane => ({ lane, w: 120, h: 22, name })
const named = (l: number, t: number, px = 14) => ({ l, t, r: l + 100, b: t + 20, px })

describe('ярлычки дорожек', () => {
  it('имя в столбце имён читается — ярлычка нет', () => {
    const [place] = roleTags([tag({ l: 40, t: 100, r: 900, b: 300 }, named(56, 108))], VIEW, [])
    expect(place).toMatchObject({ on: false, read: true })
  })

  it('начало дорожки ушло за левый край — ярлычок у края окна, на 6 px ниже верха полосы', () => {
    const [place] = roleTags([tag({ l: -400, t: 100, r: 900, b: 300 }, named(-384, 108))], VIEW, [])
    expect(place).toEqual({ x: 0, y: 106, on: true, read: false })
  })

  it('имя мельче 10 px — ярлычок и при видимом начале: снаружи у начала дорожки', () => {
    const [place] = roleTags(
      [tag({ l: 300, t: 100, r: 900, b: 300 }, named(310, 104, 9))],
      VIEW,
      [],
    )
    expect(place).toEqual({ x: 180, y: 106, on: true, read: false })
  })

  it('имя под полосой этапов или за нижним краем не читается; имени нет — тоже', () => {
    const band = { ...VIEW, t: 24 }
    const lanes = [
      tag({ l: 40, t: 0, r: 900, b: 300 }, named(56, 8)),
      tag({ l: 40, t: 300, r: 900, b: 800 }, named(56, 590)),
      tag({ l: 40, t: 300, r: 900, b: 800 }),
    ]
    expect(roleTags(lanes, band, []).map(({ read }) => read)).toEqual([false, false, false])
    expect(roleTags(lanes, band, [])[0]).toMatchObject({ y: 30, on: true })
  })

  it('видимой части полосы мало: ярлычок прижат к её низу, а меньше ярлычка — его нет', () => {
    const [low, none] = roleTags(
      [tag({ l: -400, t: -280, r: 900, b: 25 }), tag({ l: -400, t: -280, r: 900, b: 21 })],
      VIEW,
      [],
    )
    expect(low).toEqual({ x: 0, y: 3, on: true, read: false })
    expect(none).toMatchObject({ on: false, y: 0 })
  })

  it('дорожка кончилась левее, чем нужно ярлычку, — его нет', () => {
    const [short, edge] = roleTags(
      [tag({ l: -800, t: 100, r: 119, b: 300 }), tag({ l: -800, t: 100, r: 6, b: 300 })],
      VIEW,
      [],
    )
    expect(short?.on).toBe(false)
    expect(edge?.on).toBe(false)
  })

  it('островок поверх карты: ярлычок встаёт выше него в своей полосе, а некуда — его нет', () => {
    const island = { l: 0, t: 520, r: 400, b: 568 }
    const [above, none] = roleTags(
      [tag({ l: -400, t: 488, r: 900, b: 900 }), tag({ l: -400, t: 500, r: 900, b: 900 })],
      VIEW,
      [island],
    )
    expect(above).toEqual({ x: 0, y: 490, on: true, read: false })
    expect(none).toMatchObject({ on: false, y: 506 })
  })

  it('sticky ставит ярлычок на 6 px ниже верха видимой части, но не ниже низа полосы', () => {
    expect(stickyTop({ l: 0, t: 100, r: 900, b: 300 }, VIEW, 22)).toBe(106)
    expect(stickyTop({ l: 0, t: -280, r: 900, b: 300 }, VIEW, 22)).toBe(6)
    expect(stickyTop({ l: 0, t: -280, r: 900, b: 20 }, VIEW, 22)).toBe(-2)
    expect(stickyTop({ l: 0, t: 100, r: 900, b: 110 }, VIEW, 22)).toBe(106)
  })
})
