import { addEscape } from '@/shared/lib'
import type { FoldPlan } from './aim'
import { type LaneBands, MapView, type Room } from './view'
import { FIELD_X, FIELD_Y } from './zoom'

const WINDOW = { width: 1000, height: 600 }
const CENTER = { x: 500, y: 300 }

const part = () => document.createElement('div')

// Окно 1000 × 600 стоит на странице в точке (100, 50), карта — 4000 × 2000 на 100 %.
function setup(width = 4000, height = 2000, room?: () => Room, lanes: LaneBands = []) {
  const root = part()
  const toolbar = document.createElement('button')
  const frame = part()
  const sizer = part()
  const stage = part()
  stage.innerHTML =
    '<div data-node="1"><button>1</button><p>имя</p></div><i>пусто</i><b data-line="1>2"><s>подпись</s></b>' +
    '<a href="/version">Версия карты</a>'
  sizer.append(stage)
  frame.append(sizer)
  root.append(frame, toolbar)
  document.body.append(root)
  Object.defineProperties(frame, {
    clientWidth: { value: WINDOW.width },
    clientHeight: { value: WINDOW.height },
  })
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 1000, 600))
  const capture = vi.fn()
  frame.setPointerCapture = capture
  const onZoom = vi.fn<(zoom: number) => void>()
  const onClear = vi.fn<() => void>()
  const onLine = vi.fn<(id: string) => void>()
  const view = new MapView(
    { root, frame, sizer, stage },
    { onZoom, onClear, onLine, ...(room && { room }) },
  )
  view.resize(width, height, lanes)

  const zoom = () => Number(/scale\((.+)\)/.exec(stage.style.transform)?.[1])
  // Какая точка карты стоит под точкой окна.
  const under = (at: { x: number; y: number }) =>
    [(frame.scrollLeft + at.x - FIELD_X) / zoom(), (frame.scrollTop + at.y - FIELD_Y) / zoom()].map(
      Math.round,
    )
  const find = (selector: string) => {
    const found = stage.querySelector<HTMLElement>(selector)
    if (!found) throw new Error(`нет ${selector}`)
    return found
  }
  const key = (name: string, more: KeyboardEventInit = {}) => {
    const init = { key: name, bubbles: true, cancelable: true, ...more }
    const event = new KeyboardEvent('keydown', init)
    find('button').dispatchEvent(event)
    return event.defaultPrevented
  }
  // happy-dom не передаёт в WheelEvent клавиши и место указателя.
  const wheel = (
    { deltaY = 0, deltaMode = 0, ...mouse }: WheelEventInit,
    target: HTMLElement = find('button'),
  ) => {
    const init = { deltaY, deltaMode, bubbles: true, cancelable: true }
    const event = Object.assign(new WheelEvent('wheel', init), mouse)
    target.dispatchEvent(event)
    return event.defaultPrevented
  }
  const pointer = (type: string, x: number, y: number, more: PointerEventInit = {}) => {
    const mouse = { pointerId: 1, pointerType: 'mouse', buttons: 1, bubbles: true }
    const init = { ...mouse, clientX: x, clientY: y, ...more }
    find('button').dispatchEvent(new PointerEvent(type, init))
  }
  const click = (selector: string, detail = 1) => {
    const event = new MouseEvent('click', { detail, bubbles: true, cancelable: true })
    find(selector).dispatchEvent(event)
    return event.defaultPrevented
  }
  return {
    ...{ view, toolbar, frame, sizer, stage, capture, onZoom, onClear, onLine },
    ...{ zoom, under, find, key, wheel, pointer, click },
  }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'setTimeout',
      'clearTimeout',
    ],
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('первый показ', () => {
  it('75 %, левый верхний угол карты — в 24 px от угла окна, вокруг карты — поля', () => {
    const { frame, sizer, stage, zoom } = setup()

    expect(zoom()).toBe(0.75)
    expect(stage.style.getPropertyValue('--map-z')).toBe('0.75')
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X - 24, FIELD_Y - 24])
    expect([sizer.style.width, sizer.style.height]).toEqual(['6200px', '3500px'])
  })

  // Десять дорожек по 160 px, первая — с 64 px: над ней этапы. Имён дорожек нет — правила про имена нет.
  const LANES = Array.from({ length: 10 }, (_, index) => ({
    top: 64 + 160 * index,
    bottom: 224 + 160 * index,
  }))
  const room = (above: number) => () => ({ low: 24, tags: { w: 0, px: 0, col: 0 }, above })

  it('первый вид: шесть дорожек с этапами под подсказкой, начало карты у левого края; масштаб — странице', () => {
    const { frame, zoom, onZoom } = setup(3000, 1700, room(100), LANES)

    expect(zoom()).toBe(452 / 1024)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X - 24, FIELD_Y - 124])
    expect(onZoom).toHaveBeenCalledExactlyOnceWith(452 / 1024)
  })

  it('без подсказки места над картой нет', () => {
    const { frame, zoom } = setup(3000, 1700, room(0), LANES)

    expect(zoom()).toBe(552 / 1024)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X - 24, FIELD_Y - 24])
  })

  it('карта стала другого размера — вид остаётся на месте', () => {
    const { view, frame, sizer, under } = setup()
    frame.scrollLeft = 2000
    frame.scrollTop = 1500
    const before = under(CENTER)

    view.resize(5000, 2400)

    expect(under(CENTER)).toEqual(before)
    expect([sizer.style.width, sizer.style.height]).toEqual(['6950px', '3800px'])
  })
})

describe('кнопки масштаба', () => {
  it('ступень — плавно за 200 мс вокруг середины окна; страница узнаёт её в конце перехода', () => {
    const { view, zoom, under, onZoom } = setup()
    const before = under(CENTER)

    view.step(1)
    expect(zoom()).toBe(0.75)
    vi.advanceTimersByTime(100)
    expect(zoom()).toBeGreaterThan(0.9)
    expect(zoom()).toBeLessThan(1)
    expect(under(CENTER)).toEqual(before)
    expect(onZoom).not.toHaveBeenCalled()

    vi.advanceTimersByTime(150)
    expect(zoom()).toBe(1)
    expect(under(CENTER)).toEqual(before)
    expect(onZoom).toHaveBeenCalledExactlyOnceWith(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('нажатия подряд считаются от ступени, к которой карта уже идёт', () => {
    const { view, zoom } = setup()

    view.step(1)
    vi.advanceTimersByTime(50)
    view.step(1)
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(1.5)

    view.step(-1)
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(1)
  })

  it('при сокращённом движении масштаб меняется сразу', () => {
    const { view, zoom, onZoom } = setup()
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    vi.spyOn(query, 'matches', 'get').mockReturnValue(true)
    const media = vi.spyOn(window, 'matchMedia').mockReturnValue(query)

    view.step(1)

    expect(zoom()).toBe(1)
    expect(onZoom).toHaveBeenCalledExactlyOnceWith(1)
    expect(media).toHaveBeenLastCalledWith('(prefers-reduced-motion: reduce)')
  })
})

describe('сдвиг к месту', () => {
  it('вид едет на dx и dy за 200 мс по ease-out cubic, масштаб прежний', () => {
    const { view, frame, zoom } = setup()
    const [x, y] = [frame.scrollLeft, frame.scrollTop]

    view.bring(300, -20)
    vi.advanceTimersByTime(100)
    // Половина времени — 7/8 пути: быстрый старт, мягкая остановка.
    expect(frame.scrollLeft - x).toBeCloseTo(300 * 0.875, -1)
    expect(zoom()).toBe(0.75)

    vi.advanceTimersByTime(150)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([x + 300, y - 20])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('при сокращённом движении — сразу', () => {
    const { view, frame } = setup()
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    vi.spyOn(query, 'matches', 'get').mockReturnValue(true)
    vi.spyOn(window, 'matchMedia').mockReturnValue(query)
    const x = frame.scrollLeft

    view.bring(120, 0)
    expect(frame.scrollLeft).toBe(x + 120)
  })
})

describe('«Вся карта»', () => {
  it('карта целиком посередине окна; с того же масштаба карта только сдвигается', () => {
    const { view, frame, zoom, under } = setup(4000, 1000)

    view.whole()
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(0.238)
    expect(under(CENTER)).toEqual([2000, 500])

    frame.scrollLeft += 400
    view.whole()
    vi.advanceTimersByTime(60)
    expect(under(CENTER)[0]).toBeGreaterThan(2000)
    vi.advanceTimersByTime(200)
    expect(zoom()).toBe(0.238)
    expect(under(CENTER)).toEqual([2000, 500])
  })

  it('панель справа закрывает часть окна — карта целиком левее неё, ступени — вокруг середины видимой части', () => {
    const { view, zoom, under } = setup(4000, 1000)
    const middle = { x: 300, y: 300 }

    view.cover(400)
    view.whole()
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(0.138)
    expect(under(middle)).toEqual([2000, 500])

    view.step(1)
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(0.25)
    expect(under(middle)).toEqual([2000, 500])

    view.cover(0)
    view.whole()
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(0.238)
    expect(under(CENTER)).toEqual([2000, 500])
  })

  it('островок занимает низ окна, имён дорожек не прочитать — карта выше островка, слева место под ярлычки', () => {
    const tags = { w: 120, px: 14, col: 180 }
    const { view, frame, zoom } = setup(4000, 2000, () => ({ low: 120, tags, above: 0 }))

    view.whole()
    vi.advanceTimersByTime(250)
    // ярлычок шириной 120 px у края окна не заходит дальше столбца имён: до его края — 4 px
    expect(FIELD_X - frame.scrollLeft).toBeGreaterThanOrEqual(120 - 180 * zoom() + 4 - 0.5)
    expect(FIELD_Y - frame.scrollTop + 2000 * zoom()).toBeLessThanOrEqual(600 - 120 + 0.5)
    expect(zoom()).toBeLessThan(0.228)
  })

  it('не помещается и на 10 % — видно начало карты', () => {
    const { view, frame, zoom } = setup(20_000, 9000)

    view.whole()
    vi.advanceTimersByTime(250)

    expect(zoom()).toBe(0.1)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X - 24, FIELD_Y - 24])
  })
})

describe('смена вида', () => {
  const NO_TAGS = { w: 0, px: 0, col: 0 }
  // Знак «a» в прежнем виде — в (600, 368) px карты, на экране — в (474, 300); в новом — в (1500, 944), в шестой из
  // десяти дорожек по 160 px.
  const plan = (moves: boolean, more: Partial<FoldPlan> = {}): FoldPlan => ({
    level: 'overview',
    moves,
    size: { width: 3000, height: 1700 },
    lanes: Array.from({ length: 10 }, (_, index) => ({
      top: 64 + 160 * index,
      bottom: 224 + 160 * index,
    })),
    nodes: [{ id: 'a', from: { x: 600, y: 368 }, to: { x: 1500, y: 944 }, lane: 5 }],
    ...more,
  })

  it('без плавного переезда — сразу к месту и масштабу другого вида: на экране шесть дорожек', () => {
    const { view, zoom, onZoom } = setup(3000, 1700)

    view.fold(plan(false), null)
    expect(zoom()).toBeCloseTo(552 / 960)
    expect(onZoom).toHaveBeenCalledExactlyOnceWith(zoom())
  })

  it('подробности вернули, масштаб не меняли — он прежний, знак на месте; вид едет вместе с картой', () => {
    const { view, frame, zoom, onZoom } = setup(3000, 1700)
    view.fold(plan(false), null)
    const screen = (x: number) => FIELD_X + x * zoom() - frame.scrollLeft
    const seen = screen(1500)

    const back = { id: 'a', from: { x: 1500, y: 944 }, to: { x: 600, y: 368 }, lane: 0 }
    view.fold(plan(true, { level: 'details', nodes: [back] }), null)
    vi.advanceTimersByTime(140)
    expect(zoom()).toBeGreaterThan(552 / 960)
    expect(zoom()).toBeLessThan(0.75)
    vi.advanceTimersByTime(200)
    expect(zoom()).toBe(0.75)
    expect(screen(600)).toBeCloseTo(seen, 0)
    expect(onZoom).toHaveBeenLastCalledWith(0.75)
  })

  it('первое включение подробностей после входа — 75 %, знак на месте; второе — прежний масштаб', () => {
    const lanes = plan(false).lanes
    const { view, frame, zoom } = setup(
      3000,
      1700,
      () => ({ low: 24, tags: NO_TAGS, above: 0 }),
      lanes,
    )
    const screen = (x: number) => FIELD_X + x * zoom() - frame.scrollLeft
    const seen = screen(1500)
    const details = { id: 'a', from: { x: 1500, y: 944 }, to: { x: 600, y: 368 }, lane: 0 }

    view.fold(plan(false, { level: 'details', nodes: [details] }), null)
    expect(zoom()).toBe(0.75)
    expect(screen(600)).toBeCloseTo(seen, 0)

    view.step(1)
    vi.advanceTimersByTime(400)
    expect(zoom()).toBe(1)
    view.fold(plan(false), null)
    expect(zoom()).toBeLessThan(1)
    const back = { id: 'a', from: { x: 1500, y: 944 }, to: { x: 600, y: 368 }, lane: 0 }
    view.fold(plan(false, { level: 'details', nodes: [back] }), null)
    expect(zoom()).toBe(1)
  })

  it('знаков нет — вид остаётся', () => {
    const { view, zoom, onZoom } = setup(3000, 1700)

    view.fold(plan(false, { nodes: [] }), null)
    expect(zoom()).toBe(0.75)
    expect(onZoom).not.toHaveBeenCalled()
  })
})

describe('колесо', () => {
  it('с Ctrl или Cmd меняет масштаб вокруг указателя, страницу не увеличивает', () => {
    const { wheel, zoom, under } = setup()
    const at = { x: 300, y: 200 }
    const before = under(at)

    expect(wheel({ deltaY: -100, ctrlKey: true, clientX: 400, clientY: 250 })).toBe(true)
    vi.advanceTimersByTime(16)
    expect(zoom()).toBeGreaterThan(0.75)
    expect(under(at)).toEqual(before)

    expect(wheel({ deltaY: 200, metaKey: true, clientX: 400, clientY: 250 })).toBe(true)
    vi.advanceTimersByTime(16)
    expect(zoom()).toBeLessThan(0.75)
    expect(under(at)).toEqual(before)
  })

  it('колесо за кадр — один шаг масштаба; страница узнаёт масштаб после тишины, раз за жест', () => {
    const many = setup()
    const one = setup()

    many.wheel({ deltaY: -40, ctrlKey: true })
    many.wheel({ deltaY: -60, ctrlKey: true })
    expect(many.zoom()).toBe(0.75)
    one.wheel({ deltaY: -100, ctrlKey: true })
    vi.advanceTimersByTime(16)
    expect(many.zoom()).toBe(one.zoom())
    expect(many.zoom()).toBeGreaterThan(0.75)

    vi.advanceTimersByTime(100)
    many.wheel({ deltaY: -100, ctrlKey: true })
    vi.advanceTimersByTime(100)
    expect(many.onZoom).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(many.onZoom).toHaveBeenCalledExactlyOnceWith(many.zoom())
  })

  it('над панелью вида Ctrl и колесо тоже меняют масштаб карты, а не страницы', () => {
    const { wheel, toolbar, zoom } = setup()

    expect(wheel({ deltaY: -100, ctrlKey: true }, toolbar)).toBe(true)
    vi.advanceTimersByTime(16)
    expect(zoom()).toBeGreaterThan(0.75)
  })

  it('прокрутка строками — по 16 px на строку', () => {
    const lines = setup()
    const pixels = setup()

    lines.wheel({ deltaY: -3, deltaMode: 1, ctrlKey: true })
    pixels.wheel({ deltaY: -48, ctrlKey: true })
    vi.advanceTimersByTime(16)

    expect(lines.zoom()).toBe(pixels.zoom())
    expect(lines.zoom()).toBeGreaterThan(0.75)
  })

  it('без Ctrl прокручивает браузер; начатый переход останавливается', () => {
    const { view, wheel, zoom, onZoom } = setup()

    view.step(1)
    vi.advanceTimersByTime(50)
    const stopped = zoom()
    expect(wheel({ deltaY: 100 })).toBe(false)
    vi.advanceTimersByTime(300)

    expect(stopped).toBeLessThan(1)
    expect(zoom()).toBe(stopped)
    expect(onZoom).toHaveBeenLastCalledWith(stopped)
    view.step(1)
    vi.advanceTimersByTime(300)
    expect(zoom()).toBe(1)
  })
})

describe('перетаскивание', () => {
  it('двигает карту за указателем, а нажатие после него ничего не выбирает', () => {
    const { frame, find, pointer, click, capture, onClear } = setup()
    const pressed = vi.fn()
    find('button').addEventListener('click', pressed)

    pointer('pointerdown', 400, 300)
    pointer('pointermove', 402, 302)
    expect(frame.scrollLeft).toBe(FIELD_X - 24)
    expect(frame).not.toHaveAttribute('data-panning')

    pointer('pointermove', 350, 280)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X + 26, FIELD_Y - 4])
    expect(frame).toHaveAttribute('data-panning')
    expect(capture).toHaveBeenCalledExactlyOnceWith(1)
    pointer('pointermove', 360, 290)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X + 16, FIELD_Y - 14])

    pointer('pointerup', 360, 290)
    expect(frame).not.toHaveAttribute('data-panning')
    expect(click('button')).toBe(true)
    expect(pressed).not.toHaveBeenCalled()
    expect(click('button')).toBe(false)
    expect(pressed).toHaveBeenCalledOnce()
    expect(onClear).not.toHaveBeenCalled()
  })

  it('click после перетаскивания мог не прийти — нажатие с клавиатуры всё равно выбирает', () => {
    const { pointer, click } = setup()

    pointer('pointerdown', 400, 300)
    pointer('pointermove', 300, 300)
    pointer('pointerup', 300, 300)

    expect(click('button', 0)).toBe(false)
  })

  it('без нажатия, другой кнопкой, касанием и чужим указателем карта не двигается', () => {
    const { frame, pointer } = setup()
    const start = FIELD_X - 24

    pointer('pointermove', 300, 300)
    pointer('pointerdown', 400, 300, { button: 1 })
    pointer('pointermove', 300, 300)
    pointer('pointerdown', 400, 300, { pointerType: 'touch' })
    pointer('pointermove', 300, 300)
    expect(frame.scrollLeft).toBe(start)

    pointer('pointerdown', 400, 300)
    pointer('pointermove', 300, 300, { pointerId: 2 })
    expect(frame.scrollLeft).toBe(start)
    pointer('pointerup', 300, 300, { pointerId: 2 })
    pointer('pointermove', 300, 300)
    expect(frame.scrollLeft).toBe(start + 100)
  })

  it('кнопку отпустили за окном — вернувшийся указатель карту не двигает', () => {
    const { frame, pointer } = setup()
    const start = FIELD_X - 24

    pointer('pointerdown', 110, 300)
    pointer('pointermove', 300, 300, { buttons: 0 })
    pointer('pointermove', 500, 300)
    expect(frame.scrollLeft).toBe(start)

    pointer('pointerdown', 400, 300)
    pointer('pointermove', 300, 300)
    expect(frame).toHaveAttribute('data-panning')
    pointer('pointermove', 200, 300, { buttons: 0 })
    expect(frame).not.toHaveAttribute('data-panning')
    expect(frame.scrollLeft).toBe(start + 100)
  })

  it('полосы прокрутки справа и снизу двигает браузер, а не перетаскивание', () => {
    const { frame, pointer } = setup()

    pointer('pointerdown', 1105, 300)
    pointer('pointermove', 1105, 400)
    pointer('pointerdown', 400, 655)
    pointer('pointermove', 500, 655)

    expect([frame.scrollLeft, frame.scrollTop]).toEqual([FIELD_X - 24, FIELD_Y - 24])
  })

  it('прерванное перетаскивание кончается, новое нажатие снова выбирает', () => {
    const { frame, pointer, click } = setup()

    pointer('pointerdown', 400, 300)
    pointer('pointermove', 300, 300)
    pointer('pointercancel', 300, 300)
    pointer('pointermove', 100, 300)
    expect(frame.scrollLeft).toBe(FIELD_X + 76)

    pointer('pointerdown', 400, 300)
    pointer('pointerup', 400, 300)
    expect(click('button')).toBe(false)
  })
})

describe('выбор', () => {
  it('нажатие на пустое место снимает выбор, на знак, его подпись, линию и ссылку — нет', () => {
    const { click, onClear } = setup()

    click('button')
    click('p')
    click('s')
    click('a')
    expect(onClear).not.toHaveBeenCalled()

    click('i')
    expect(onClear).toHaveBeenCalledOnce()
  })

  it('нажатие по линии или её подписи выбирает её по data-line; по знаку и пустому месту — нет', () => {
    const { click, onLine } = setup()

    click('button')
    click('i')
    expect(onLine).not.toHaveBeenCalled()

    click('s')
    expect(onLine).toHaveBeenCalledExactlyOnceWith('1>2')
  })
})

describe('клавиши', () => {
  it('«+» и «−» меняют масштаб, 0 — «Вся карта», Esc снимает выбор', () => {
    const { key, zoom, under, onClear } = setup()
    const press = (name: string) => {
      expect(key(name)).toBe(true)
      vi.advanceTimersByTime(250)
      return zoom()
    }

    expect(press('+')).toBe(1)
    expect(press('=')).toBe(1.5)
    expect(press('-')).toBe(1)
    expect(press('_')).toBe(0.75)
    expect(press('0')).toBe(0.238)
    expect(under(CENTER)).toEqual([2000, 1000])
    expect(onClear).not.toHaveBeenCalled()
    press('Escape')
    expect(onClear).toHaveBeenCalledOnce()
  })

  it('Esc, который забрал элемент внутри окна — меню у знака, — выбор не снимает', () => {
    const { key, find, onClear } = setup()
    find('button').addEventListener('keydown', (event) => event.preventDefault(), { once: true })

    key('Escape')
    expect(onClear).not.toHaveBeenCalled()
  })

  it('открыт шаг Esc — «Только карта», панель, — Esc идёт общему стеку шагов, выбор окно не снимает', () => {
    const { key, onClear } = setup()
    const close = vi.fn()
    const off = addEscape('screen', close)

    expect(key('Escape')).toBe(true)
    expect(close).toHaveBeenCalledOnce()
    expect(onClear).not.toHaveBeenCalled()
    off()
  })

  it('Shift со стрелкой сдвигает вид на 120 px', () => {
    const { frame, key } = setup()
    const left = FIELD_X - 24
    const top = FIELD_Y - 24
    const press = (name: string) => {
      expect(key(name, { shiftKey: true })).toBe(true)
      return [frame.scrollLeft, frame.scrollTop]
    }

    expect(press('ArrowRight')).toEqual([left + 120, top])
    expect(press('ArrowDown')).toEqual([left + 120, top + 120])
    expect(press('ArrowLeft')).toEqual([left, top + 120])
    expect(press('ArrowUp')).toEqual([left, top])
  })

  it('остальные клавиши и сочетания с Ctrl, Cmd и Alt остаются странице', () => {
    const { key, zoom } = setup()

    expect(key('ArrowRight')).toBe(false)
    expect(key('a')).toBe(false)
    expect(key('+', { ctrlKey: true })).toBe(false)
    expect(key('-', { metaKey: true })).toBe(false)
    expect(key('0', { altKey: true })).toBe(false)
    vi.advanceTimersByTime(250)
    expect(zoom()).toBe(0.75)
  })
})

it('закрытое окно не двигается: переход остановлен, обработчики сняты', () => {
  const { view, wheel, key, zoom } = setup()

  view.step(1)
  view.close()
  vi.advanceTimersByTime(300)

  expect(zoom()).toBe(0.75)
  expect(wheel({ deltaY: -100, ctrlKey: true })).toBe(false)
  expect(key('+')).toBe(false)
})

describe('подсказки на карте', () => {
  it('режим островка и перетаскивание глушат подсказки карты; нажатие без сдвига — нет', () => {
    const { view, frame, pointer } = setup()
    const muted = () => frame.hasAttribute('data-tip-mute')
    expect(muted()).toBe(false)

    view.mode(true)
    expect(muted()).toBe(true)
    view.mode(false)
    expect(muted()).toBe(false)

    pointer('pointerdown', 300, 300)
    pointer('pointermove', 302, 301)
    expect(muted()).toBe(false)
    pointer('pointermove', 340, 300)
    expect(muted()).toBe(true)
    pointer('pointerup', 340, 300)
    expect(muted()).toBe(false)
  })

  it('пока вид едет — подсказок нет; пришёл — есть, если знак не мельче 14 px', () => {
    const { view, frame, zoom } = setup()
    const muted = () => frame.hasAttribute('data-tip-mute')

    view.step(-1)
    vi.advanceTimersByTime(16)
    expect(muted()).toBe(true)
    vi.advanceTimersByTime(300)
    expect(zoom()).toBe(0.5)
    expect(muted()).toBe(false)

    view.step(-1)
    vi.advanceTimersByTime(300)
    expect(zoom()).toBe(0.25)
    expect(muted()).toBe(true)
  })
})
