import {
  type Background,
  backgrounds,
  type SliceLink,
  sliceLink,
  type XpmMap,
} from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { StageMarks } from './stages'

// Срез момента: столбец — ±0,9 d вокруг середины знака, в столбце — знаки, чьи середины ближе 0,6 d.
const COLUMN = 0.9 * UNIT
const NEAR = 0.6 * UNIT

// sel — выбранный знак; strong — тот же момент: одновременно или параллельно; weak — тот же столбец, но не тот же
// момент: «или», по порядку, порядок не задан; bg — фоновая точка коридора: её время — весь коридор.
export type RingKind = 'sel' | 'strong' | 'weak' | 'bg'

export interface SliceRing {
  id: string
  // Середина знака в px карты на 100 %.
  x: number
  y: number
  kind: RingKind
  // Как знак связан с выбранным — краткой строкой у кольца: номеров на карте нет; у выбранного — пусто.
  note: string
  // Полная строка, с именами узлов, — в подсказке при наведении и для чтеца; пусто — хватает краткой.
  full: string
}

export interface MomentSlice {
  // Столбец среза в px карты на 100 %; window — окно коридора: выбрано его событие или фоновая точка.
  x0: number
  x1: number
  window: boolean
  // Высота карты в px на 100 %: столбец — во всю её высоту.
  depth: number
  // Ярлык окна коридора у верха окна карты; у столбца — пусто: этап среза называет полоса этапов.
  tag: string
  rings: SliceRing[]
  // Этап среза — его отрезок в полосе этапов отмечен.
  stage: string | null
}

const STRONG: ReadonlySet<SliceLink['how']> = new Set(['sync', 'pass', 'mark', 'parallel'])

// Подпись связи: у кольца — краткая, полная — с именами узлов, в подсказке и для чтеца.
function linkNote(link: SliceLink, name: (id: string) => string): Pick<SliceRing, 'note' | 'full'> {
  const only = (note: string) => ({ note, full: '' })
  switch (link.how) {
    case 'sync':
      return only(t('karta.karta-processa.slice-sync.caption'))
    case 'pass':
      return {
        note: t('karta.karta-processa.slice-pass-brief.caption'),
        full: t('karta.karta-processa.slice-pass.caption', {
          from: name(link.from),
          to: name(link.to),
        }),
      }
    case 'mark':
      return {
        note: t('karta.karta-processa.slice-mark-brief.caption'),
        full: t('karta.karta-processa.slice-mark.caption', { of: name(link.of) }),
      }
    case 'parallel':
      return only(t('karta.karta-processa.slice-parallel.caption', { after: name(link.after) }))
    case 'or':
      return only(t('karta.karta-processa.slice-or.caption', { after: name(link.after) }))
    case 'flow':
      return {
        note: t('karta.karta-processa.slice-flow-brief.caption'),
        full: t('karta.karta-processa.slice-flow.caption', {
          from: name(link.from),
          to: name(link.to),
        }),
      }
    case 'none':
      return only(t('karta.karta-processa.slice-none.caption'))
  }
}

// Время фона: от начала коридора до его конца; выбран сам фон — его окно, иначе — «в любой момент».
function groundNote(ground: Background, name: (id: string) => string, own: boolean): string {
  const from = name(ground.from)
  const to = ground.to === null ? null : name(ground.to)
  const period = ground.period
  if (period) {
    return to === null
      ? t('karta.karta-processa.slice-periodic-open.caption', { period, from })
      : t('karta.karta-processa.slice-periodic.caption', { period, from, to })
  }
  if (own) {
    return to === null
      ? t('karta.karta-processa.slice-window-open.caption', { from })
      : t('karta.karta-processa.slice-window.caption', { from, to })
  }
  return to === null
    ? t('karta.karta-processa.slice-background-open.caption', { from })
    : t('karta.karta-processa.slice-background.caption', { from, to })
}

// Срез момента у выбранного узла: что происходит в тот же момент, что рядом по столбцу, но не одновременно, и что идёт
// фоном. Узла на карте нет — среза нет.
export function momentSlice(
  map: XpmMap,
  layout: MapLayout,
  stages: StageMarks,
  id: string,
): MomentSlice | null {
  const places = new Map(layout.nodes.map((place) => [place.node.id, place]))
  const me = places.get(id)
  if (!me) return null
  const at = (place: MapLayout['nodes'][number]) => ({ x: place.x * UNIT, y: place.y * UNIT })
  const name = (node: string) => places.get(node)?.node.name ?? node
  const grounds = backgrounds(map)
  const sel: SliceRing = { id, ...at(me), kind: 'sel', note: '', full: '' }

  const own = grounds.find(({ event, points }) => event === id || points.includes(id))
  const span = own && layout.corridors.find((corridor) => corridor.id === own.id)
  if (own && span) {
    const [x0, x1] = [span.x0 * UNIT - COLUMN, span.x1 * UNIT + COLUMN]
    const tag = groundNote(own, name, true)
    // раскладка поставила знак вне его окна: те же слова и у самого знака, иначе их рядом с ним не увидеть
    const outside = sel.x < x0 || sel.x > x1
    return {
      x0,
      x1,
      window: true,
      depth: layout.height * UNIT,
      tag,
      rings: [{ ...sel, note: outside ? tag : '' }],
      stage: null,
    }
  }

  const away = new Set(grounds.flatMap(({ event, points }) => [event, ...points]))
  const column = layout.nodes
    .filter(
      ({ node, x }) => node.id !== id && !away.has(node.id) && Math.abs(x * UNIT - sel.x) <= NEAR,
    )
    .map((place): SliceRing => {
      const link = sliceLink(map, id, place.node.id)
      return {
        id: place.node.id,
        ...at(place),
        kind: STRONG.has(link.how) ? 'strong' : 'weak',
        ...linkNote(link, name),
      }
    })
  const behind = grounds.flatMap((ground) => {
    const span = layout.corridors.find((corridor) => corridor.id === ground.id)
    if (!span || sel.x < span.x0 * UNIT - NEAR || sel.x > span.x1 * UNIT + NEAR) return []
    return ground.points.flatMap((point): SliceRing[] => {
      const place = places.get(point)
      return place && point !== id
        ? [{ id: point, ...at(place), kind: 'bg', note: groundNote(ground, name, false), full: '' }]
        : []
    })
  })
  const stage = stages.list.filter(({ x }) => x - NEAR <= sel.x).at(-1)
  return {
    x0: sel.x - COLUMN,
    x1: sel.x + COLUMN,
    window: false,
    depth: layout.height * UNIT,
    tag: '',
    rings: [sel, ...column, ...behind],
    stage: stage?.id ?? null,
  }
}

// Прямоугольник [l, t, r, b].
export type Rect = readonly [number, number, number, number]

// Место подписи: точка карты в px на 100 % и сдвиг от неё в px экрана — подпись идёт за картой и в плавном переходе.
export interface Spot {
  x: number
  dx: number
  y: number
  dy: number
}

// Подпись — на 0,95 d вбок от середины знака и на 0,75 d над ней или под ней; над помехой поднимается не дальше 1,25 d.
const SIDE = 0.95 * UNIT
const RISE = 0.75 * UNIT
const LIFT = 1.25 * UNIT

const overlaps = (a: Rect, b: Rect) =>
  a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1

// Места подписей у колец: первое свободное — справа сверху, слева сверху, они же над помехой, справа снизу, слева снизу.
// Подпись не закрывает текст листа и знаки (busy, в px карты на 100 %) и другие подписи и целиком видна по ширине окна
// (view — его видимая часть в px содержимого). Места нет — подписи нет: связь видна по кольцу. sizes — размер подписи на
// экране, null — подписи нет.
export function placeNotes(
  rings: readonly SliceRing[],
  sizes: readonly ({ w: number; h: number } | null)[],
  busy: readonly Rect[],
  view: { left: number; right: number },
  at: { x: number; y: number; zoom: number },
): (Spot | null)[] {
  const screen = ({ x, dx, y, dy }: Spot, w: number, h: number): Rect => {
    const left = at.x + x * at.zoom + dx
    const top = at.y + y * at.zoom + dy
    return [left, top, left + w, top + h]
  }
  const taken: Rect[] = busy.map(([l, t, r, b]) => [
    at.x + l * at.zoom,
    at.y + t * at.zoom,
    at.x + r * at.zoom,
    at.y + b * at.zoom,
  ])
  return rings.map((ring, index) => {
    const size = sizes[index]
    if (!size) return null
    const { w, h } = size
    const blocks = (spot: Spot) => taken.filter((other) => overlaps(screen(spot, w, h), other))
    const seen = (spot: Spot) => {
      const [left, , right] = screen(spot, w, h)
      return left >= view.left - 0.5 && right <= view.right + 0.5
    }
    const up = (side: 1 | -1): Spot => ({
      x: ring.x + side * SIDE,
      dx: side > 0 ? 0 : -w,
      y: ring.y - RISE,
      dy: -h,
    })
    const down = (side: 1 | -1): Spot => ({
      x: ring.x + side * SIDE,
      dx: side > 0 ? 0 : -w,
      y: ring.y + RISE,
      dy: 0,
    })
    // выше того, что мешает, пока подъём не больше 1,25 d
    const lift = (from: Spot): Spot | null => {
      let spot = from
      for (let step = 0; step < 3; step += 1) {
        const over = blocks(spot)
        if (over.length === 0) return spot
        const top = (Math.min(...over.map((other) => other[1])) - at.y) / at.zoom
        spot = { x: spot.x, dx: spot.dx, y: top, dy: -h - 2 }
        if (screen(from, w, h)[1] - screen(spot, w, h)[1] > LIFT * at.zoom) return null
      }
      return null
    }
    const spot = [up(1), up(-1), lift(up(1)), lift(up(-1)), down(1), down(-1)].find(
      (candidate): candidate is Spot =>
        candidate !== null && seen(candidate) && blocks(candidate).length === 0,
    )
    if (!spot) return null
    taken.push(screen(spot, w, h))
    return spot
  })
}
