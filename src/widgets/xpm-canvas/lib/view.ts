import { escapeOpen } from '@/shared/lib'
import { type FoldPlan, foldAim, heldNode, type Seen, startAim, type Tags, wholeAim } from './aim'
import { FOLD, foldEase } from './fold'
import { UNIT } from './geometry'
import {
  easeOut,
  FIELD_X,
  FIELD_Y,
  mapPointAt,
  type Point,
  scrollFor,
  VIEW_PAD,
  wheelZoom,
  ZOOM_START,
  zoomStep,
} from './zoom'

// Сколько длится переход к новому масштабу, мс.
const GLIDE = 200
// Сколько тишины после колеса — и масштаб уходит странице: строка для чтеца и слои окна узнают его раз за жест, мс.
const QUIET = 150
// С какого сдвига указателя в пикселях нажатие — перетаскивание карты, а не выбор знака.
const DRAG = 4
// На сколько пикселей карту сдвигает Shift со стрелкой.
const SHIFT = 120
// Высота строки в пикселях: часть мышей считает прокрутку строками.
const LINE = 16
// Знак мельче стольких пикселей — подсказок на карте нет: не видно, к чему она.
const TIP_MIN = 14

const ARROWS = new Map([
  ['ArrowLeft', { x: -SHIFT, y: 0 }],
  ['ArrowRight', { x: SHIFT, y: 0 }],
  ['ArrowUp', { x: 0, y: -SHIFT }],
  ['ArrowDown', { x: 0, y: SHIFT }],
])

// Окно с прокруткой, лист с полями вокруг карты и сама карта, которую лист показывает в масштабе. root — окно
// вместе с панелью вида поверх него.
export interface ViewParts {
  root: HTMLElement
  frame: HTMLElement
  sizer: HTMLElement
  stage: HTMLElement
}

export interface ViewEvents {
  // Новый масштаб — в конце плавного перехода и после тишины колеса; кадры движения идут мимо страницы.
  onZoom: (zoom: number) => void
  // Нажатие на пустое место или Esc.
  onClear: () => void
  // Нажатие по полосе или подписи линии: адрес линии из её data-line.
  onLine: (id: string) => void
  // Что поверх карты у краёв окна: его обходят «Вся карта» и смена вида.
  room?: () => Room
}

// Что поверх карты у краёв окна: сколько у низа занимает островок с просветом над ним, ярлычки дорожек слева; above —
// место над картой под подсказку у её начала, px экрана.
export interface Room {
  low: number
  tags: Tags
  above: number
}

// Островка, ярлычков и подсказки нет: у низа — поле, как у других краёв.
const NO_ROOM: Room = { low: VIEW_PAD, tags: { w: 0, px: 0, col: 0 }, above: 0 }

// Полосы дорожек карты сверху вниз, px на 100 %.
export type LaneBands = readonly { top: number; bottom: number }[]

interface Drag {
  pointer: number
  // Точка окна, где нажата кнопка.
  from: Point
  // Прокрутка в начале перетаскивания; null — указатель ещё почти не сдвинулся.
  scroll: Point | null
}

// Вид карты в окне: масштаб и место. Кадры движения правят стили и прокрутку сами, без перерисовки React.
export class MapView {
  readonly #parts: ViewParts
  readonly #events: ViewEvents
  readonly #listeners: (() => void)[] = []
  #width = 0
  #height = 0
  // Сколько пикселей окна справа закрывает панель: видимая часть карты — левее неё.
  #cover = 0
  #zoom = ZOOM_START
  // Масштаб, к которому идёт переход: от него считается следующий шаг.
  #goal = ZOOM_START
  // Масштаб, который знает страница.
  #told = ZOOM_START
  #frame = 0
  #quiet = 0
  // Колесо за кадр: сдвиг в px и точка окна под указателем — масштаб меняется раз в кадр.
  #roll = 0
  #rollBy = 0
  #rollAt: Point = { x: 0, y: 0 }
  #opened = false
  // Масштаб до и после прошлой смены вида: подробности вернули, а масштаб с тех пор не меняли — он прежний.
  #folded: { from: number; to: number } | null = null
  #drag: Drag | null = null
  // Перетаскивание кончилось: следующий за ним click ничего не выбирает.
  #dragged = false
  // Режим островка и движение вида: подсказок на карте нет.
  #mode = false
  #moving = false

  constructor(parts: ViewParts, events: ViewEvents) {
    this.#parts = parts
    this.#events = events
    const { root, frame } = parts
    this.#listen(root, 'wheel', (event) => this.#wheel(event), { passive: false })
    this.#listen(frame, 'pointerdown', (event) => this.#down(event))
    this.#listen(frame, 'pointermove', (event) => this.#move(event))
    this.#listen(frame, 'pointerup', (event) => this.#up(event))
    this.#listen(frame, 'pointercancel', (event) => this.#up(event))
    this.#listen(frame, 'click', (event) => this.#click(event), { capture: true })
    this.#listen(frame, 'keydown', (event) => this.#key(event))
  }

  close() {
    this.#halt()
    cancelAnimationFrame(this.#roll)
    clearTimeout(this.#quiet)
    for (const remove of this.#listeners) remove()
  }

  // Размер карты в пикселях на 100 %. Первый показ — первый вид от начала карты (startAim), дальше вид остаётся на
  // месте.
  resize(width: number, height: number, lanes: LaneBands = []) {
    this.#width = width
    this.#height = height
    if (this.#opened) {
      this.#show(this.#zoom, this.#scroll())
      return
    }
    this.#opened = true
    const { seen, tags, above } = this.#room()
    const aim = startAim(seen, tags, lanes, above)
    this.#land(aim.zoom, { x: FIELD_X - aim.edge.x, y: FIELD_Y - aim.edge.y })
  }

  // Сколько окна закрывает панель справа, пока окно не ужалось: от этого «Вся карта» и середина для ступеней масштаба.
  cover(width: number) {
    this.#cover = width
  }

  // Вид сдвигается на dx и dy тем же переходом, что и масштаб: знак выходит из-под панели, место — в видимую часть.
  bring(dx: number, dy: number) {
    const { x, y } = this.#scroll()
    this.#glide(this.#goal, { x: x + dx, y: y + dy })
  }

  mode(on: boolean) {
    this.#mode = on
    this.#mute()
  }

  // Ступень мельче или крупнее вокруг середины видимой части.
  step(direction: 1 | -1) {
    this.#glideTo(zoomStep(this.#goal, direction))
  }

  // «Вся карта» — посередине видимой части левее панели и выше островка, слева — место под ярлычки дорожек; не
  // помещается и в самом мелком масштабе — видно её начало.
  whole() {
    const { seen, tags } = this.#room()
    const { zoom, edge } = wholeAim(seen, { width: this.#width, height: this.#height }, tags)
    this.#glide(zoom, { x: FIELD_X - edge.x, y: FIELD_Y - edge.y })
  }

  // Смена вида: карта переезжает к местам другой раскладки (переходы листа, FOLD мс), вид — к её месту и масштабу за
  // то же время и по той же кривой. Держится знак chosen, если он в средней половине видимой части, иначе ближайший к
  // её середине; где он встанет и какой будет масштаб — foldAim. Знак на экране стоит — вид держит его, едет — ровно
  // ведёт край карты.
  fold(plan: FoldPlan, chosen: string | null) {
    const zoom = this.#zoom
    const scroll = this.#scroll()
    const { seen, tags } = this.#room()
    const screen = ({ x, y }: Point): Point => ({
      x: FIELD_X + x * zoom - scroll.x,
      y: FIELD_Y + y * zoom - scroll.y,
    })
    const held = heldNode(plan, seen, chosen, screen)
    if (!held) return
    const p = screen(held.from)
    const was = this.#folded
    // первая смена вида после входа включает подробности в начальном масштабе
    const back = was === null ? ZOOM_START : Math.abs(zoom / was.to - 1) < 1e-3 ? was.from : null
    const aim = foldAim(seen, tags, { p, zoom, back }, { ...plan, at: held.to, lane: held.lane })
    this.#folded = { from: zoom, to: aim.zoom }
    const end = { x: FIELD_X - aim.edge.x, y: FIELD_Y - aim.edge.y }
    cancelAnimationFrame(this.#frame)
    if (!plan.moves) {
      this.#land(aim.zoom, end)
      return
    }
    const axis = (key: 'x' | 'y', field: number) => {
      const stays = Math.abs(aim.edge[key] + held.to[key] * aim.zoom - p[key]) < 1
      return (eased: number, at: number) =>
        stays
          ? field + (held.from[key] + (held.to[key] - held.from[key]) * eased) * at - p[key]
          : scroll[key] + (end[key] - scroll[key]) * eased
    }
    const x = axis('x', FIELD_X)
    const y = axis('y', FIELD_Y)
    this.#fly(aim.zoom, (eased, at) => ({ x: x(eased, at), y: y(eased, at) }))
  }

  #listen<Type extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: Type,
    listener: (event: HTMLElementEventMap[Type]) => void,
    options: AddEventListenerOptions = {},
  ) {
    target.addEventListener(type, listener, options)
    this.#listeners.push(() => target.removeEventListener(type, listener, options))
  }

  #room(): { seen: Seen; tags: Tags; above: number } {
    const { width, height } = this.#seen()
    const { low, tags, above } = this.#events.room?.() ?? NO_ROOM
    return { seen: { width, height, low }, tags, above }
  }

  #seen() {
    const { clientWidth, clientHeight } = this.#parts.frame
    return { width: Math.max(clientWidth - this.#cover, 0), height: clientHeight }
  }

  #scroll(): Point {
    const { scrollLeft: x, scrollTop: y } = this.#parts.frame
    return { x, y }
  }

  // Точка окна под указателем.
  #at({ clientX, clientY }: MouseEvent): Point {
    const { left, top } = this.#parts.frame.getBoundingClientRect()
    return { x: clientX - left, y: clientY - top }
  }

  #show(zoom: number, scroll: Point) {
    const { frame, sizer, stage } = this.#parts
    this.#zoom = zoom
    sizer.style.width = `${this.#width * zoom + 2 * FIELD_X}px`
    sizer.style.height = `${this.#height * zoom + 2 * FIELD_Y}px`
    stage.style.transform = `scale(${zoom})`
    // обводки и зоны нажатия держат размер на экране
    stage.style.setProperty('--map-z', String(zoom))
    frame.scrollLeft = scroll.x
    frame.scrollTop = scroll.y
    this.#mute()
  }

  // Подсказок на карте нет (data-tip-mute для слоя подсказок): режим, карту тянут, вид едет, знак мельче TIP_MIN.
  #mute() {
    const panning = (this.#drag?.scroll ?? null) !== null
    const busy = this.#mode || panning || this.#moving || this.#zoom * UNIT < TIP_MIN
    this.#parts.frame.toggleAttribute('data-tip-mute', busy)
  }

  // Масштаб, к которому идёт вид: странице он уходит после тишины.
  #aim(zoom: number) {
    this.#goal = zoom
    clearTimeout(this.#quiet)
    this.#quiet = window.setTimeout(() => this.#tell(), QUIET)
  }

  #tell() {
    clearTimeout(this.#quiet)
    if (this.#goal === this.#told) return
    this.#told = this.#goal
    this.#events.onZoom(this.#goal)
  }

  // Переход пришёл: масштаб и место — конечные, страница узнаёт масштаб сразу.
  #land(goal: number, end: Point) {
    this.#moving = false
    this.#show(goal, end)
    this.#goal = goal
    this.#tell()
  }

  // Прокрутка, при которой в новом масштабе точка карты под at остаётся на месте.
  #held(zoom: number, at: Point): Point {
    return scrollFor(mapPointAt(this.#scroll(), at, this.#zoom), at, zoom)
  }

  // Переход остановлен на полпути: масштаб — тот, что на экране.
  #halt() {
    cancelAnimationFrame(this.#frame)
    this.#moving = false
    this.#aim(this.#zoom)
    this.#mute()
  }

  #glideTo(zoom: number) {
    const { width, height } = this.#seen()
    this.#glide(zoom, this.#held(zoom, { x: width / 2, y: height / 2 }))
  }

  // Плавный переход к масштабу и месту; при сокращённом движении — сразу.
  #glide(goal: number, end: Point) {
    cancelAnimationFrame(this.#frame)
    clearTimeout(this.#quiet)
    this.#goal = goal
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#land(goal, end)
      return
    }
    const from = this.#zoom
    const start = this.#scroll()
    const began = performance.now()
    this.#moving = true
    const tick = (now: number) => {
      const share = Math.max(0, (now - began) / GLIDE)
      if (share >= 1) {
        this.#land(goal, end)
        return
      }
      const eased = easeOut(share)
      const zoom = from * (goal / from) ** eased
      // место меняется вместе с масштабом, иначе точка под серединой окна в пути уплывает
      const way = goal === from ? eased : (zoom - from) / (goal - from)
      this.#show(zoom, {
        x: start.x + (end.x - start.x) * way,
        y: start.y + (end.y - start.y) * way,
      })
      this.#frame = requestAnimationFrame(tick)
    }
    this.#frame = requestAnimationFrame(tick)
  }

  // Переход смены вида — FOLD мс по кривой переезда листа: масштаб — по геометрии, место — по path.
  #fly(goal: number, path: (eased: number, zoom: number) => Point) {
    clearTimeout(this.#quiet)
    this.#goal = goal
    const from = this.#zoom
    const began = performance.now()
    this.#moving = true
    const tick = (now: number) => {
      const share = Math.max(0, (now - began) / FOLD)
      if (share >= 1) {
        this.#land(goal, path(1, goal))
        return
      }
      const eased = foldEase(share)
      const zoom = from * (goal / from) ** eased
      this.#show(zoom, path(eased, zoom))
      this.#frame = requestAnimationFrame(tick)
    }
    this.#frame = requestAnimationFrame(tick)
  }

  // Колесо с Ctrl или Cmd (его же присылает щипок тачпада) меняет масштаб вокруг указателя, без них окно
  // прокручивается само. События за кадр копятся: в браузере их бывает по нескольку на кадр.
  #wheel(event: WheelEvent) {
    this.#halt()
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    const step = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE : 1
    this.#rollBy += event.deltaY * step
    this.#rollAt = this.#at(event)
    this.#roll ||= requestAnimationFrame(() => this.#rollOn())
  }

  #rollOn() {
    this.#roll = 0
    const zoom = wheelZoom(this.#zoom, this.#rollBy)
    this.#rollBy = 0
    this.#show(zoom, this.#held(zoom, this.#rollAt))
    this.#aim(zoom)
  }

  // Касание прокручивает окно само, перетаскивает карту основная кнопка мыши или пера.
  #down(event: PointerEvent) {
    this.#dragged = false
    if (event.button !== 0 || event.pointerType === 'touch') return
    const { clientWidth, clientHeight } = this.#parts.frame
    const from = this.#at(event)
    // полосу прокрутки двигает браузер
    if (from.x > clientWidth || from.y > clientHeight) return
    this.#drag = { pointer: event.pointerId, from, scroll: null }
  }

  #move(event: PointerEvent) {
    const drag = this.#drag
    if (drag?.pointer !== event.pointerId) return
    // кнопку отпустили за окном: без этого карта липла бы к вернувшемуся указателю
    if (event.buttons === 0) {
      this.#up(event)
      return
    }
    const { frame } = this.#parts
    const at = this.#at(event)
    const x = at.x - drag.from.x
    const y = at.y - drag.from.y
    if (!drag.scroll) {
      if (Math.hypot(x, y) < DRAG) return
      this.#halt()
      drag.scroll = this.#scroll()
      frame.dataset.panning = ''
      frame.setPointerCapture(event.pointerId)
      this.#mute()
    }
    frame.scrollLeft = drag.scroll.x - x
    frame.scrollTop = drag.scroll.y - y
  }

  #up(event: PointerEvent) {
    if (this.#drag?.pointer !== event.pointerId) return
    this.#dragged = this.#drag.scroll !== null
    this.#drag = null
    delete this.#parts.frame.dataset.panning
    this.#mute()
  }

  #click(event: MouseEvent) {
    // у нажатия с клавиатуры detail — 0: к перетаскиванию оно не относится
    if (this.#dragged && event.detail > 0) {
      event.stopPropagation()
      event.preventDefault()
      this.#dragged = false
      return
    }
    const { target } = event
    if (!(target instanceof Element)) return
    // Полоса нажатия линии и её подпись выбирают линию; знак и его подпись выбирают сами, ссылка ведёт сама — пустым
    // местом окно их не считает. После перетаскивания нажатие сюда не доходит.
    const line = target.closest('[data-line]')?.getAttribute('data-line')
    if (line) this.#events.onLine(line)
    else if (!target.closest('a, button, [data-node]')) this.#events.onClear()
  }

  #key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const arrow = event.shiftKey ? ARROWS.get(event.key) : undefined
    if (arrow) {
      this.#halt()
      const { x, y } = this.#scroll()
      this.#show(this.#zoom, { x: x + arrow.x, y: y + arrow.y })
    } else if (event.key === '+' || event.key === '=') this.step(1)
    else if (event.key === '-' || event.key === '_') this.step(-1)
    else if (event.key === '0') this.whole()
    // Открыт шаг — режим, панель, выбор, «Только карта», — Esc закрывает его общим стеком шагов, а не здесь. Esc,
    // который забрал элемент внутри окна — меню у знака, — выбор тоже не снимает.
    else if (event.key === 'Escape' && !event.defaultPrevented && !escapeOpen()) {
      this.#events.onClear()
    } else return
    event.preventDefault()
  }
}
