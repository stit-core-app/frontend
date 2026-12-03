import { get, need, nth } from './access'
import { UNIT } from './geometry'
import type { Level, MapLayout } from './layout'
import { TAG } from './role-tags'
import { clampZoom, fitZoom, type Point, VIEW_PAD, ZOOM_START } from './zoom'

// Подгонка вида к видимой части окна — «Вся карта» и смена вида. Видимая часть — левее панели справа и выше островка,
// сверху — под полосой этапов (поле 24). Слева карта оставляет место ярлычкам дорожек, когда имён в столбце не прочитать.

// Сколько дорожек подряд встаёт на экран без подробностей; меньше четырёх — никогда.
const LANES_FIT = 6
const LANES_MIN = 4
// Знак и знак с именем справа от него, px на 100 %: по ширине знак с именем остаётся на экране.
const SIGN = 32
const SIGN_NAMED = 176
// Ярлычок не доходит до правого края столбца имён, px экрана.
const TAG_EDGE = 4
// Просвет над дорожками и под ними — не больше, px экрана.
const GAP = 16
// Вся карта встаёт целиком, если масштаб для этого мельче ещё не больше чем на десятую.
const NEAR = 0.9

// Видимая часть окна, px экрана: ширина левее панели справа, высота окна и сколько у его низа занимает островок.
export interface Seen {
  width: number
  height: number
  low: number
}

// Ярлычки дорожек: самый широкий — на экране; кегль имени дорожки и ширина столбца имён — на 100 %.
export interface Tags {
  w: number
  px: number
  col: number
}

export interface Size {
  width: number
  height: number
}

export interface Aim {
  zoom: number
  // Левый верхний угол карты в окне, px экрана.
  edge: Point
}

// Откуда смена вида: знак, который держим, на экране и масштаб сейчас; back — масштаб до прошлой смены вида, если с
// неё масштаб не меняли.
export interface FoldFrom {
  p: Point
  zoom: number
  back: number | null
}

// Куда: вид, размер карты и полосы дорожек в нём (px на 100 %), место знака и номер его дорожки.
export interface FoldTo {
  level: Level
  size: Size
  lanes: readonly { top: number; bottom: number }[]
  at: Point
  lane: number
}

// Смена вида для окна: знаки — места в прежнем виде и в новом, px на 100 %; moves — карта переезжает плавно.
export interface FoldPlan extends Omit<FoldTo, 'at' | 'lane'> {
  moves: boolean
  nodes: readonly { id: string; from: Point; to: Point; lane: number }[]
}

// Смена вида и выбранный знак: его окно держит под взглядом, если он на экране.
export interface FoldTurn {
  plan: FoldPlan
  chosen: string | null
}

const clamp = (value: number, a: number, b: number) =>
  Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b))

// Поле слева от карты, которое нужно ярлычкам при масштабе zoom: ярлычок стоит у края окна и не заходит дальше столбца
// имён. Имя читается — ярлычка нет, и поля не нужно.
export const tagWant = (tags: Tags, zoom: number) =>
  tags.w > 0 && tags.px * zoom < TAG.px - 0.01 ? tags.w - tags.col * zoom + TAG_EDGE : 0

// Поле слева для карты шириной width, которая встаёт посередине между полем и right при масштабе не крупнее most; lo —
// поле без ярлычков. Им хватает места — lo; нет — поле ровно под них, а масштаб мельче, сколько надо.
export function tagField(width: number, right: number, most: number, lo: number, tags: Tags) {
  let field = lo
  for (let turn = 0; turn < 8; turn += 1) {
    const zoom = Math.min(most, (right - field) / width)
    const want = tagWant(tags, zoom)
    if (field + (right - field - width * zoom) / 2 >= want - 0.25) break
    field = Math.max(field, want)
  }
  return field
}

// «Вся карта»: карта целиком в видимой части с полем 24, слева — с местом под ярлычки дорожек; не крупнее 100 %. Не
// помещается и в самом мелком масштабе — видно её начало.
export function wholeAim(seen: Seen, size: Size, tags: Tags): Aim {
  const high = seen.height - VIEW_PAD - seen.low
  const right = seen.width - VIEW_PAD
  const field = tagField(size.width, right, Math.min(1, high / size.height), VIEW_PAD, tags)
  const wide = right - field
  const zoom = fitZoom({ width: wide + 2 * VIEW_PAD, height: high + 2 * VIEW_PAD }, size)
  return {
    zoom,
    edge: {
      x: field + Math.max(wide - size.width * zoom, 0) / 2,
      y: VIEW_PAD + Math.max(high - size.height * zoom, 0) / 2,
    },
  }
}

// Первый вид — общий вид от начала карты: столбец имён дорожек у левого края видимой части, сверху ряд этапов и первая
// дорожка, над картой — above под подсказку. Масштаб — правило общего вида от ZOOM_START: шесть дорожек с первой вместе
// с рядом этапов, имена дорожек не мельче 10 px, но четыре дорожки видны всегда; у карты дорожек меньше — недостающие
// считаются по самой высокой.
export function startAim(
  seen: Seen,
  tags: Tags,
  lanes: readonly { top: number; bottom: number }[],
  above: number,
): Aim {
  const top = VIEW_PAD + above
  const high = seen.height - seen.low - top
  const all = lanes.length
  let zoom = ZOOM_START
  // окно ещё без размера — масштаб начальный
  if (all > 0 && high > 0) {
    const tall = Math.max(...lanes.map(({ top: a, bottom: b }) => b - a))
    // от верха карты: ряд этапов над первой дорожкой — тоже на экране
    const rows = (count: number, most: number) => {
      const real = Math.min(count, all)
      const reach = nth(lanes, real - 1).bottom + (count - real) * tall
      return { zoom: Math.min(most, high / reach) }
    }
    zoom = clampZoom(laneRows(rows, ZOOM_START, nameZoom(tags, ZOOM_START), all).zoom)
  }
  return { zoom, edge: { x: Math.max(VIEW_PAD, tagWant(tags, zoom)), y: top } }
}

// Масштаб, при котором имена дорожек — ровно 10 px, но не крупнее most; кегля имён не знаем — правила про имена нет.
function nameZoom(tags: Tags, most: number) {
  return tags.px > 0 ? Math.min(most, TAG.px / tags.px) : 0
}

// Правило общего вида: на экране шесть дорожек подряд при масштабе не крупнее most; имена дорожек мельче 10 px —
// дорожек по одной меньше при масштабе имён small, но четыре видны всегда. rows — лучший вид с count дорожками.
function laneRows<Best extends { zoom: number }>(
  rows: (count: number, most: number) => Best,
  most: number,
  small: number,
  all: number,
): Best {
  let best = rows(LANES_FIT, most)
  for (let count = LANES_FIT - 1; count >= Math.min(LANES_MIN, all); count -= 1) {
    if (best.zoom >= small - 1e-9) break
    best = rows(count, small)
  }
  return best
}

interface Rows {
  zoom: number
  edge: number
  shift: number
}

// Смена вида: где встанет карта и какой будет масштаб. Подробности вернули — масштаб прежний, если его не меняли, и
// знак на месте. Без подробностей на экран встают шесть дорожек подряд вместе с дорожкой знака; у карты их меньше —
// недостающие считаются по самой высокой. Масштаб только мельчает, имена дорожек — не мельче 10 px, но четыре дорожки
// видны всегда. Вся карта помещается, если масштаб мельче ещё не больше чем на десятую, — она целиком, посередине. Нет —
// по высоте карта сдвигается ради дорожек на наименьшее, по ширине знак остаётся под взглядом, а левее столбца имён —
// место под ярлычки, если знак с ним помещается.
export function foldAim(seen: Seen, tags: Tags, from: FoldFrom, to: FoldTo): Aim {
  const { p } = from
  const { at, size } = to
  if (to.level === 'details' || to.lanes.length === 0) {
    const zoom = from.back ?? from.zoom
    return { zoom, edge: { x: p.x - at.x * zoom, y: p.y - at.y * zoom } }
  }
  const top = VIEW_PAD
  const low = seen.height - seen.low
  const room = seen.width
  const all = to.lanes.length
  const tall = Math.max(...to.lanes.map(({ top: a, bottom: b }) => b - a))
  const small = nameZoom(tags, from.zoom)
  // лучший вид с count дорожками подряд: масштаб не крупнее most, а по высоте карта сдвигается меньше всего
  const rows = (count: number, most: number): Rows => {
    const real = Math.min(count, all)
    let best: Rows | null = null
    for (
      let first = Math.max(0, to.lane - real + 1);
      first <= Math.min(to.lane, all - real);
      first += 1
    ) {
      const a = nth(to.lanes, first).top
      const b = nth(to.lanes, first + real - 1).bottom
      const zoom = Math.min(most, (low - top) / (b - a + (count - real) * tall))
      // этапы над первой дорожкой — целиком, если помещаются
      const head = first === 0 && b * zoom <= low - top
      const start = head ? 0 : a
      const gap = Math.max(0, Math.min(GAP, (low - top - (b - start) * zoom) / 2))
      const want = p.y - at.y * zoom
      const edge =
        first === 0 && !head
          ? top - a * zoom
          : clamp(want, top + gap - start * zoom, low - gap - b * zoom)
      if (!best || Math.abs(edge - want) < best.shift) {
        best = { zoom, edge, shift: Math.abs(edge - want) }
      }
    }
    return need(best)
  }
  const best = laneRows(rows, from.zoom, small, all)
  const fit = Math.min(room / size.width, (low - top) / size.height)
  if (fit >= best.zoom || (fit >= best.zoom * NEAR && fit * tags.px >= TAG.px)) {
    const field = tagField(
      size.width,
      room,
      Math.min(best.zoom, (low - top) / size.height),
      0,
      tags,
    )
    const zoom = clampZoom(Math.min(best.zoom, fit, (room - field) / size.width))
    return {
      zoom,
      edge: {
        x: field + (room - field - size.width * zoom) / 2,
        y: top + (low - top - size.height * zoom) / 2,
      },
    }
  }
  const zoom = clampZoom(best.zoom)
  const wide = size.width * zoom
  const x = at.x * zoom
  const named = SIGN_NAMED * zoom
  const near = VIEW_PAD + SIGN * zoom
  let left = clamp(p.x, near, Math.max(near, room - VIEW_PAD - named)) - x
  const want = tagWant(tags, zoom)
  const field = want > 0 && x + named + TAG.free + want <= room ? want : 0
  if (x + named + TAG.free + field <= room) left = Math.max(field, left)
  const high = size.height * zoom
  return {
    zoom,
    edge: {
      x:
        wide <= room
          ? Math.min(Math.max((room - wide) / 2, field), room - wide)
          : clamp(left, room - wide, field),
      y: high <= low - top ? top + (low - top - high) / 2 : best.edge,
    },
  }
}

// Знаки для смены вида: место в прежнем виде и в новом, px на 100 %, и номер дорожки в новом. Знака, которого в прежней
// раскладке нет (карта сменилась вместе с видом), вид не держит.
export function foldPlan(was: MapLayout, next: MapLayout, moves: boolean): FoldPlan {
  const places = new Map(was.nodes.map(({ node, x, y }) => [node.id, { x: x * UNIT, y: y * UNIT }]))
  const lanes = new Map(next.lanes.map(({ id }, index) => [id, index]))
  return {
    level: next.level,
    moves,
    size: { width: next.width * UNIT, height: next.height * UNIT },
    lanes: next.lanes.map(({ top, bottom }) => ({ top: top * UNIT, bottom: bottom * UNIT })),
    nodes: next.nodes.flatMap(({ node, x, y }) => {
      const from = places.get(node.id)
      return from
        ? [{ id: node.id, from, to: { x: x * UNIT, y: y * UNIT }, lane: get(lanes, node.lane) }]
        : []
    }),
  }
}

// Знак, который смена вида держит под взглядом: выбранный, если он в средней половине видимой части по ширине и по
// высоте, иначе ближайший к её середине. Выбранный у края — не тот, на который смотрят: взгляд — у середины.
// screen — место на экране по месту в прежнем виде.
export function heldNode(
  plan: FoldPlan,
  seen: Seen,
  chosen: string | null,
  screen: (at: Point) => Point,
): FoldPlan['nodes'][number] | null {
  const high = seen.height - seen.low
  const middle = ({ x, y }: Point) =>
    Math.abs(x - seen.width / 2) <= seen.width / 4 && Math.abs(y - high / 2) <= high / 4
  const picked = plan.nodes.find(({ id }) => id === chosen)
  if (picked && middle(screen(picked.from))) return picked
  let best: FoldPlan['nodes'][number] | null = null
  let far = Number.POSITIVE_INFINITY
  for (const node of plan.nodes) {
    const { x, y } = screen(node.from)
    const away = Math.hypot(x - seen.width / 2, y - high / 2)
    if (away < far) {
      far = away
      best = node
    }
  }
  return best
}
