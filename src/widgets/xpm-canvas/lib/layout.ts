import type { XpmMap, XpmNode } from '@/entities/xpm-map'
import { append, get, nth } from './access'
import { layoutColumns } from './columns'
import {
  ARROW,
  type Box,
  CORNER,
  GAP,
  HAT,
  HAT_TOP,
  half,
  hits,
  NAME_UP,
  near,
  type Point,
  type Segment,
  type Size,
} from './geometry'
import { jointMarks, Labels, type MapText, type Shortage } from './labels'
import { buildModel, type Model, nodeOf, rowIndex, type Wire } from './model'
import { type Route, Router } from './router'
import { type SizeOf, STRIP_WIDTHS, sizeKey } from './sizes'
import { LEFT, SPACE, STEP, STEP_BRIEF } from './space'

// Место под ряд или дорожку, в которых ничего не стоит.
const EMPTY_UP = 0.5
const EMPTY_DOWN = 2
// Сколько раз карта раздвигается, чтобы встали все подписи.
const ATTEMPTS = 80
// Просвет (по 0,25 d) и дорожку (по 0,5 d) раздвигают, пока прибавка меньше двух размеров подписи и ещё 2 d: у края
// зоны просвет растёт по очереди с двух сторон. Подписи, которой не помогло и это, не поможет и больше — она встаёт у
// своего места как есть, а карта не растягивается зря.
const roomy = (added: number, need: number) => added >= 2 * (need + 1)
// Сколько линий без пути пробуют провести раньше других.
const RETRIES = 8
// Сдвиг второй линии пары «туда и обратно» от первой, в d.
const TWIN = 0.35

// Вид карты: с подробностями — под точкой уточнение и блок, без них — общий вид: имя и плашки каналов.
export type Level = 'details' | 'overview'

// Что занимает участок ряда: от x0 до x1, на сколько вверх и вниз от его линии.
interface Profile {
  x0: number
  x1: number
  up: number
  down: number
}

// Занятый участок: от x0 до x1 и до какой высоты вниз.
interface Busy {
  x0: number
  x1: number
  low: number
}

// Горизонтальный ход линий по дорожке сетки y; слившиеся линии — один ход.
interface Run {
  y: number
  x0: number
  x1: number
  routes: Set<Route>
}

export interface Line {
  wire: Wire
  points: Point[]
  arrow: boolean
  // Разрыв под подпись: номер отрезка и место подписи.
  gap: { segment: number; box: Box } | null
}

export interface LaidCorridor {
  id: string
  note: string
  first: string
  x0: number
  x1: number
  // Строка ряда вех.
  track: number
  open: boolean
}

export interface LaidZone {
  id: string
  unknown: boolean
  lane: string
  box: Box
}

export interface MapLayout {
  level: Level
  // Шаг столбцов вида: с подробностями — обычный, без них — ровный по самому широкому столбцу.
  step: number
  width: number
  height: number
  lanes: { id: string; top: number; bottom: number }[]
  // strip — ширина подписи события в ряду вех в px; у узла в ряду дорожки её нет.
  nodes: { node: XpmNode; x: number; y: number; strip: number | null }[]
  lines: Line[]
  legs: Segment[]
  zones: LaidZone[]
  corridors: { id: string; x0: number; x1: number; y: number; open: boolean }[]
  texts: MapText[]
  // Линии, которым на карте не нашлось пути.
  missed: Wire[]
  // Что раскладка ослабила, чтобы карта легла: для журнала агента.
  journal: string[]
}

const touches = (a: { x0: number; x1: number }, x0: number, x1: number) =>
  a.x0 < x1 + 0.5 && x0 < a.x1 + 0.5

// Раскладка карты: столбцы по току, линии поиском пути, ряды «по силуэту» блоков, подписи без наложений. Не
// встала подпись — просвет или дорожка становится шире, и раскладка считается снова. Без подробностей — та же
// раскладка по подписям общего вида: столбцы те же, шаг ровный, без уточнений, блоков, имён рядов и заметок
// коридоров.
export function layoutMap(map: XpmMap, size: SizeOf, level: Level = 'details'): MapLayout {
  const model = buildModel(map)
  if (model.placed.length === 0) return emptyLayout(model, level)
  return new Layout(model, size, level).result()
}

function emptyLayout(model: Model, level: Level): MapLayout {
  const height = EMPTY_UP + EMPTY_DOWN + 2 * SPACE.lane
  const lanes = model.lanes.map((lane, index) => ({
    id: lane.id,
    top: SPACE.strip + index * height,
    bottom: SPACE.strip + (index + 1) * height,
  }))
  return {
    level,
    step: STEP,
    width: LEFT + 4 * STEP,
    height: nth(lanes, -1).bottom,
    lanes,
    nodes: [],
    lines: [],
    legs: [],
    zones: [],
    corridors: [],
    texts: [],
    missed: [],
    journal: [],
  }
}

export class Layout {
  readonly model: Model
  readonly size: SizeOf
  // Без подробностей: подписи — имя и плашки, шаг столбцов ровный.
  readonly brief: boolean
  readonly col: ReadonlyMap<string, number>
  readonly #count: number
  // Узлы каждого столбца и половина самого широкого знака в нём: столбцы встают один раз, а спрашивают их на каждом
  // шаге раскладки.
  readonly #columns: XpmNode[][]
  readonly #widest: number[]
  readonly #router: Router
  readonly #missed: Wire[] = []
  readonly #journal: string[] = []
  // Добавка к низу дорожки и к ряду вех (пустой ключ), чтобы встала подпись.
  readonly #more = new Map<string, number>()
  // Сколько раз в просвете столбца не хватило места.
  readonly #tries = new Map<number, number>()
  readonly laneTop = new Map<string, number>()
  readonly laneBottom = new Map<string, number>()
  width = 0
  height = 0
  stripHeight = 0
  lines: Line[] = []
  legs: { event: string; points: Segment }[] = []
  corridors: LaidCorridor[] = []
  zones: LaidZone[] = []
  // Высота каждой строки ряда вех и строка каждого события в нём.
  trackY: number[] = []
  track = new Map<string, number>()
  #texts: MapText[] = []
  // Ширина подписи события в ряду вех.
  #wide = new Map<string, number>()
  #stripX = new Map<string, number>()
  // Места дорожек сетки в просветах, осей столбцов, их правых краёв и краёв зон.
  #gutters = new Map<string, number>()
  #axes: number[] = []
  #right: number[] = []
  #borders = new Map<string, number>()
  #rowY: number[] = []
  #profiles: Profile[][] = []
  // Ходы над рядом и под его блоками: у хода линии — отступ от ряда или место на карте.
  #overY = new Map<string, number>()
  #underY = new Map<string, number>()
  #hanging: Run[][] = []
  // Шаг столбцов этого вида: с подробностями — обычный, без них — ровный по самому широкому столбцу.
  #step = STEP

  constructor(model: Model, size: SizeOf, level: Level = 'details') {
    this.model = model
    this.size = size
    this.brief = level === 'overview'
    this.col = layoutColumns(model, this.#journal)
    this.#count = Math.max(...this.col.values()) + 1
    this.#columns = Array.from({ length: this.#count }, (): XpmNode[] => [])
    for (const id of model.placed) nth(this.#columns, get(this.col, id)).push(nodeOf(model, id))
    this.#widest = this.#columns.map((here) => Math.max(...here.map(half)))
    const depth = model.rows.map((_, row) =>
      Math.max(0, ...this.#inRow(row).map((id) => GAP + this.labelSize(id)[1])),
    )
    this.#router = route(model, this.col, depth, this.#missed)
    for (const { from, to } of this.#router.rough) {
      this.#journal.push(`линия ${from} → ${to}: в сетке места нет, путь идёт поверх чужих линий`)
    }
    for (const { wire, partner } of this.#router.twins) {
      this.#journal.push(
        `линия ${wire.from} → ${wire.to} идёт рядом с ${partner.from} → ${partner.to}`,
      )
    }
    for (const { from, to } of this.#missed) {
      this.#journal.push(`линии ${from} → ${to} нет пути и поверх чужих: на карте её нет`)
    }
    this.#solve()
  }

  result(): MapLayout {
    return {
      level: this.brief ? 'overview' : 'details',
      step: this.#step,
      width: this.width,
      height: this.height,
      lanes: this.model.lanes.map(({ id }) => ({
        id,
        top: get(this.laneTop, id),
        bottom: get(this.laneBottom, id),
      })),
      nodes: this.model.ids.map((id) => {
        const [x, y] = this.place(id)
        return { node: nodeOf(this.model, id), x, y, strip: this.#wide.get(id) ?? null }
      }),
      lines: this.lines,
      legs: this.legs.map((leg) => leg.points),
      zones: this.zones,
      corridors: this.corridors.map(({ id, x0, x1, track, open }) => ({
        id,
        x0,
        x1,
        y: nth(this.trackY, track),
        open,
      })),
      texts: this.#texts,
      missed: this.#missed,
      journal: this.#journal,
    }
  }

  // Центр знака.
  place(id: string): Point {
    const track = this.track.get(id)
    if (track !== undefined) return [get(this.#stripX, id), nth(this.trackY, track)]
    return [nth(this.#axes, get(this.col, id)), nth(this.#rowY, rowIndex(this.model, id))]
  }

  // Размер подписи узла вместе с блоком; без подробностей — имя и плашки.
  labelSize(id: string): Size {
    const wide = this.#wide.get(id)
    return this.#stripSize(id, wide)
  }

  // Без подробностей подпись канала не нужна, если канал уже назван в подписи линии: «Курьер» и «курьер раз в день».
  quiet({ channel, label }: Wire): boolean {
    const name = (this.model.channels.get(channel) ?? channel).toLowerCase()
    return this.brief && name !== '' && label.toLowerCase().includes(name)
  }

  // Подпись события в ряду вех шириной width; у узла дорожки ширины нет. Без подробностей ширина ничего не меняет.
  #stripSize(id: string, width: number | undefined): Size {
    if (this.brief) return this.size(sizeKey.brief(id))
    return this.size(width === undefined ? sizeKey.label(id) : sizeKey.strip(id, width))
  }

  // Узлы ряда слева направо.
  inRow(row: number): string[] {
    return this.#inRow(row).sort((a, b) => get(this.col, a) - get(this.col, b))
  }

  #inRow(row: number): string[] {
    return this.model.placed.filter((id) => rowIndex(this.model, id) === row)
  }

  #inColumn(column: number): readonly XpmNode[] {
    return nth(this.#columns, column)
  }

  #solve() {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const short = this.#attempt(false)
      if (!short) return
      const columns = short.columns.filter(
        (column) => !roomy((this.#tries.get(column) ?? 0) * 0.25, short.need),
      )
      const lane = short.lane
      const deeper = lane !== null && !roomy(this.#more.get(lane) ?? 0, short.need)
      if (columns.length === 0 && !deeper) break
      for (const column of columns) {
        this.#tries.set(column, (this.#tries.get(column) ?? 0) + 1)
      }
      if (deeper) {
        this.#more.set(lane, (this.#more.get(lane) ?? 0) + 0.5)
      }
    }
    // Место так и не нашлось: подписи встают у своих линий как есть.
    this.#attempt(true)
  }

  #attempt(force: boolean): Shortage | null {
    this.#layColumns()
    this.#layProfiles()
    this.#layStrip()
    this.#layRows()
    this.#layLines()
    const labels = new Labels(this, force)
    const short = labels.place()
    this.#texts = labels.texts
    return short
  }

  // ---------- координаты

  // Дорожки просветов, по которым идут вертикали линий.
  #usedGutters(): Map<number, number[]> {
    const used = new Map<number, number[]>()
    for (const { cells } of this.#router.routes) {
      for (const [index, [x]] of cells.slice(1).entries()) {
        const { type, c, k } = nth(this.#router.xs, x)
        if (type !== 'G' || nth(cells, index)[0] !== x) continue
        if (!used.get(c)?.includes(k)) append(used, c, k)
      }
    }
    for (const list of used.values()) list.sort((a, b) => a - b)
    return used
  }

  // Добавка к просвету — до края зоны и после него: понемногу, по очереди с обеих сторон от края.
  #room(column: number, hasBorder: boolean): Point {
    const tries = this.#tries.get(column) ?? 0
    if (!hasBorder) return [0, tries * 0.25]
    return tries % 2 ? [((tries + 1) / 2) * 0.25, 0] : [0, (tries / 2) * 0.25]
  }

  #layColumns() {
    const { model } = this
    const gutters = this.#usedGutters()
    const entered = new Set(this.#router.routes.map(({ wire }) => wire.to))
    const borders = { end: new Set<number>(), start: new Set<number>() }
    for (const zone of model.zones) {
      const [a, b] = this.zoneColumns(zone.from, zone.to)
      borders.start.add(a)
      borders.end.add(b + 1)
    }
    const turn = Math.max(SPACE.turn, ARROW + GAP + CORNER)
    // Ось столбца, который начинается в start: перед знаками — края зон и дорожки линий просвета.
    const column = (c: number, start: number): number => {
      const here = this.#inColumn(c)
      const wide = Math.max(...here.map(half))
      const edges = (['end', 'start'] as const).filter((side) => borders[side].has(c))
      const [before, after] = this.#room(c, edges.length > 0)
      let x = start + before
      for (const side of edges) {
        x += SPACE.zone
        this.#borders.set(`${side}${c}`, x)
      }
      const side = x
      x += after
      const mine = gutters.get(c) ?? []
      mine.forEach((k, index) => {
        x += index === 0 ? SPACE.zone : SPACE.track
        this.#gutters.set(`${c}.${k}`, x)
      })
      const enter = Math.max(...here.map((node) => half(node) + (entered.has(node.id) ? turn : 0)))
      let axis = x + wide
      if (mine.length > 0) axis = x + Math.max(enter, wide)
      else if (edges.length > 0) axis = x + wide + SPACE.zone
      for (const node of here) {
        // стрелка границы слева
        if (node.edge === 'начало') axis = Math.max(axis, side + half(node) + 2.25)
      }
      return axis
    }
    // Столбцы слева направо; step — ось не ближе step к оси слева: остаток просвета — сразу за её подписями.
    const spread = (step: number | null): number => {
      this.#gutters = new Map()
      this.#borders = new Map()
      this.#axes = []
      this.#right = []
      let left = LEFT
      for (let c = 0; c < this.#count; c += 1) {
        const here = this.#inColumn(c)
        let axis = column(c, left)
        const before = this.#axes.at(-1)
        if (step !== null && before !== undefined && axis < before + step) {
          axis = column(c, left + before + step - axis)
        }
        this.#axes.push(axis)
        left = Math.max(
          axis + (this.brief ? STEP_BRIEF : STEP) - 0.5,
          ...here.map((node) => axis + half(node) + this.labelSize(node.id)[0] + SPACE.block),
        )
        if (here.some((node) => node.edge === 'продолжение')) left = Math.max(left, axis + 2.75)
        this.#right.push(left)
      }
      return left
    }
    let left = spread(null)
    this.#step = STEP
    if (this.brief) {
      // Без подробностей шаг ровный — по самому широкому столбцу; шире — только за таблицей решений.
      const steps = this.#axes
        .slice(1)
        .flatMap((axis, c) => (this.#inColumn(c).some(answers) ? [] : [axis - nth(this.#axes, c)]))
      this.#step = Math.max(STEP_BRIEF, ...steps)
      left = spread(this.#step)
    }
    left += this.#room(this.#count, false)[1]
    for (const [index, k] of (gutters.get(this.#count) ?? []).entries()) {
      left += index === 0 ? SPACE.zone : SPACE.track
      this.#gutters.set(`${this.#count}.${k}`, left)
    }
    this.width = left + 1.5
  }

  // Столбцы зоны слева направо.
  zoneColumns(from: string, to: string): Point {
    const a = get(this.col, from)
    const b = get(this.col, to)
    return [Math.min(a, b), Math.max(a, b)]
  }

  // Край зоны у столбца; правого края у последнего столбца нет — там край карты.
  border(side: 'start' | 'end', column: number): number {
    return this.#borders.get(`${side}${column}`) ?? this.width - 0.8
  }

  #x(index: number): number {
    const { type, c, k } = nth(this.#router.xs, index)
    if (type === 'G') {
      return (
        this.#gutters.get(`${c}.${k}`) ?? (c === 0 ? LEFT - 0.5 : nth(this.#right, c - 1)) + 0.25
      )
    }
    const axis = nth(this.#axes, c)
    return type === 'V' ? axis : axis + nth(this.#widest, c) + GAP + CORNER
  }

  #y(index: number, wire: Wire): number {
    const { type, r, k } = nth(this.#router.ys, index)
    if (type === 'TOP') return 0
    const row = nth(this.#rowY, r)
    if (type === 'H') return row
    if (type === 'T') return row + tableRowDown(k)
    if (type === 'F') return row + (this.#underY.get(`${wire.n}:${index}`) ?? 3)
    // Над рядом — отступ вверх, под блоками ряда выше — место; хода нет — вертикаль идёт насквозь.
    const over = this.#overY.get(`${wire.n}:${index}`) ?? -2
    return over < 0 ? row + over : over
  }

  // Горизонтальные ходы по дорожкам сетки над рядами (U) или под их блоками (F).
  #runs(type: 'U' | 'F'): Run[] {
    const found = new Map<number, Run[]>()
    for (const route of this.#router.routes) {
      const { cells } = route
      for (let from = 0; from < cells.length - 1; ) {
        const [x, y] = nth(cells, from)
        let to = from
        while (to + 1 < cells.length && nth(cells, to + 1)[1] === y) to += 1
        if (to > from && nth(this.#router.ys, y).type === type) {
          const ends = [this.#x(x), this.#x(nth(cells, to)[0])]
          append(found, y, {
            y,
            x0: Math.min(...ends),
            x1: Math.max(...ends),
            routes: new Set([route]),
          })
        }
        from = Math.max(to, from + 1)
      }
    }
    return [...found.values()]
      .flatMap((runs) => merge(runs.sort((a, b) => a.x0 - b.x0)))
      .sort((a, b) => nth(this.#router.ys, a.y).k - nth(this.#router.ys, b.y).k)
  }

  // Что занимает каждый ряд: узлы с блоками, подписи рядов и каналов, линии и ходы над рядом и под блоками.
  #layProfiles() {
    const { model, size } = this
    const profiles = model.rows.map((): Profile[] => [])
    const { routes, ys } = this.#router
    const branchUp = new Set(
      routes.filter(({ start, wire }) => start === 'U' && wire.label).map(({ wire }) => wire.from),
    )
    const joints = jointMarks(model, (row) => this.inRow(row))
    const tops = new Map<string, number>()
    for (const id of model.placed) {
      const node = nodeOf(model, id)
      const axis = nth(this.#axes, get(this.col, id))
      const [width, height] = this.labelSize(id)
      let up = node.optional ? HAT_TOP : half(node)
      if (joints.has(id)) up += GAP + size(sizeKey.joint(id))[1]
      if (branchUp.has(id)) up = Math.max(up, half(node) + GAP + 0.95)
      tops.set(id, up)
      nth(profiles, rowIndex(model, id)).push({
        x0: axis - half(node),
        x1: axis + half(node) + width,
        up,
        down: GAP + height,
      })
    }
    model.rows.forEach((row, index) => {
      const first = this.inRow(index)[0]
      const profile = nth(profiles, index)
      if (first === undefined) {
        profile.push({ x0: LEFT, x1: LEFT, up: EMPTY_UP, down: EMPTY_DOWN })
        return
      }
      if (!row.name || this.brief) return
      // имя ряда — над первой точкой
      const [width, height] = size(sizeKey.row(row.lane, row.id))
      const axis = nth(this.#axes, get(this.col, first))
      profile.push({
        x0: axis - 0.5,
        x1: axis + 0.5 + width,
        up: get(tops, first) + GAP + height,
        down: 0,
      })
    })
    for (const wire of model.wires) {
      if (wire.kind !== 'touch' || !wire.channel || this.quiet(wire)) continue
      // канал взаимодействия — справа от линии, над нижней точкой
      const low = rowIndex(model, wire.to) > rowIndex(model, wire.from) ? wire.to : wire.from
      const [width, height] = size(sizeKey.channel(wire.n))
      const axis = nth(this.#axes, get(this.col, low))
      nth(profiles, rowIndex(model, low)).push({
        x0: axis,
        x1: axis + 0.35 + width,
        up: get(tops, low) + GAP + height,
        down: 0,
      })
    }
    for (const { cells } of routes) {
      for (const [[xa, ya], [xb, yb]] of pairs(cells)) {
        const { type, r, k } = nth(ys, ya)
        if (ya !== yb || (type !== 'H' && type !== 'T')) continue
        nth(profiles, r).push({
          x0: Math.min(this.#x(xa), this.#x(xb)),
          x1: Math.max(this.#x(xa), this.#x(xb)),
          up: 0.06,
          down: type === 'H' ? 0.06 : tableRowDown(k) + 0.1,
        })
      }
    }
    this.#layOver(profiles)
    this.#layUnder(profiles)
    this.#profiles = profiles
  }

  // Ходы над рядом: над всем, что стоит на их участке. Точек под ходом нет — он встанет под блоками ряда выше.
  #layOver(profiles: Profile[][]) {
    const { model } = this
    const { ys } = this.#router
    const first = new Set(
      model.lanes.map((lane) => model.rows.findIndex((row) => row.lane === lane.id)),
    )
    const placed = model.rows.map((): { x0: number; x1: number; off: number }[] => [])
    this.#overY = new Map()
    this.#hanging = model.rows.map((): Run[] => [])
    for (const run of this.#runs('U')) {
      const { r } = nth(ys, run.y)
      const around = nth(profiles, r).filter((p) => p.x0 < run.x1 + 0.25 && run.x0 < p.x1 + 0.25)
      if (!first.has(r) && !around.some((p) => p.down > 1)) {
        nth(this.#hanging, r).push(run)
        continue
      }
      const heights = around.filter((p) => p.up > 0.1).map((p) => p.up)
      const others = nth(placed, r).filter((other) => touches(other, run.x0, run.x1))
      let off = Math.max(
        Math.max(0.5, ...heights) + SPACE.over,
        ...others.map((other) => other.off + SPACE.track),
      )
      if (run.routes.size > 1) {
        // ход общий — подпись встанет на своей вертикали
        for (const { wire } of run.routes) {
          if (wire.label) off = Math.max(off, 1.9 + this.size(sizeKey.line(wire.n))[1])
        }
      }
      nth(placed, r).push({ x0: run.x0, x1: run.x1, off })
      for (const { wire } of run.routes) this.#overY.set(`${wire.n}:${run.y}`, -off)
    }
    placed.forEach((list, r) => {
      nth(profiles, r).push(...list.map(({ x0, x1, off }) => ({ x0, x1, up: off, down: 0 })))
    })
  }

  // Обход под блоками — под самым глубоким блоком своего участка.
  #layUnder(profiles: Profile[][]) {
    const placed = profiles.map((): { x0: number; x1: number; off: number }[] => [])
    this.#underY = new Map()
    for (const run of this.#runs('F')) {
      const { r } = nth(this.#router.ys, run.y)
      const deep = nth(profiles, r)
        .filter((p) => p.x0 < run.x1 && run.x0 < p.x1 && p.down > 1)
        .map((p) => p.down)
      const others = nth(placed, r).filter((other) => touches(other, run.x0, run.x1))
      const off = Math.max(
        Math.max(1, ...deep) + SPACE.rows,
        ...others.map((other) => other.off + SPACE.track),
      )
      nth(placed, r).push({ x0: run.x0, x1: run.x1, off })
      for (const { wire } of run.routes) this.#underY.set(`${wire.n}:${run.y}`, off)
    }
    placed.forEach((list, r) => {
      nth(profiles, r).push(...list.map(({ x0, x1, off }) => ({ x0, x1, up: 0, down: off })))
    })
  }

  // Ряды «по силуэту»: каждый следующий — сразу под тем, что над ним, с одинаковым отступом.
  #layRows() {
    const { model } = this
    this.#rowY = model.rows.map(() => 0)
    let y = this.stripHeight
    for (const lane of model.lanes) {
      this.laneTop.set(lane.id, y)
      const top = y
      // дорожка не ниже имени в столбце имён: длинное имя растит её, а не налезает на соседнюю
      const name = this.size(this.brief ? sizeKey.laneBrief(lane.id) : sizeKey.lane(lane.id))[1]
      const busy: Busy[] = []
      let above: number | null = null
      for (const [r, row] of model.rows.entries()) {
        if (row.lane !== lane.id) continue
        const profile = nth(this.#profiles, r)
        let at = y + SPACE.lane + Math.max(...profile.map((p) => p.up))
        if (above !== null) {
          this.#hang(r, above, busy)
          at = above + SPACE.row
          for (const p of profile) {
            for (const other of busy) {
              if (touches(other, p.x0, p.x1)) at = Math.max(at, other.low + SPACE.rows + p.up)
            }
          }
        }
        this.#rowY[r] = at
        above = at
        busy.push(...profile.map((p) => ({ x0: p.x0, x1: p.x1, low: at + p.down })))
      }
      y = Math.max(
        Math.max(...busy.map((other) => other.low)) + SPACE.lane + (this.#more.get(lane.id) ?? 0),
        top + name,
      )
      this.laneBottom.set(lane.id, y)
    }
    this.height = y
  }

  // Ходы над рядом r, под которыми нет точек, — под блоками ряда выше.
  #hang(r: number, above: number, busy: Busy[]) {
    const { ys } = this.#router
    const runs = [...nth(this.#hanging, r)].sort((a, b) => nth(ys, b.y).k - nth(ys, a.y).k)
    for (const run of runs) {
      const lows = busy.filter((other) => touches(other, run.x0, run.x1)).map((other) => other.low)
      const low = Math.max(above + 0.5, ...lows) + SPACE.rows
      busy.push({ x0: run.x0, x1: run.x1, low })
      for (const { wire } of run.routes) this.#overY.set(`${wire.n}:${run.y}`, low)
    }
  }

  // ---------- ряд вех и коридоров

  #layStrip() {
    const { model, size } = this
    const x = new Map<string, number>()
    for (const [event, point] of model.attach) {
      x.set(event, nth(this.#axes, get(this.col, point)))
    }
    // событие внутри коридора стоит над началом своей линии
    for (const { event, from } of model.corridors) x.set(event, get(x, from) + STEP)
    for (const { wire, start, cells } of this.#router.routes) {
      if (start === 'strip') x.set(wire.from, this.#x(nth(cells, 0)[0]))
    }
    this.#stripX = x
    this.#widen()

    const span = (id: string): Segment[0] => [
      get(x, id) - 0.85,
      get(x, id) + 0.6 + this.labelSize(id)[0] + 0.5,
    ]
    const taken: Point[][] = []
    this.track = new Map()
    const put = (ids: readonly string[], [from, to]: Point): number => {
      let track = taken.findIndex((list) => list.every(([a, b]) => b < from || to < a))
      if (track < 0) track = taken.push([]) - 1
      nth(taken, track).push([from, to])
      for (const id of ids) this.track.set(id, track)
      return track
    }
    this.corridors = model.corridors.map((corridor) => {
      const x0 = get(x, corridor.from)
      const x1 = corridor.to === undefined ? this.width - 1 : get(x, corridor.to)
      const ids = [corridor.from, corridor.event, ...(corridor.to ? [corridor.to] : [])]
      const fresh = ids.filter((id) => !this.track.has(id))
      const track = put(fresh, [x0 - 0.85, Math.max(x1 + 0.25, ...fresh.map((id) => span(id)[1]))])
      return {
        id: corridor.id,
        note: corridor.note ?? '',
        first: corridor.from,
        x0,
        x1,
        track,
        open: corridor.to === undefined,
      }
    })
    const free = model.strip.filter((id) => !this.track.has(id))
    for (const id of free.sort((a, b) => get(x, a) - get(x, b))) put([id], span(id))

    // строки — «по силуэту», как ряды: сразу под тем, что над ними
    const fill = taken.map((): Profile[] => [])
    for (const [id, track] of this.track) {
      const [width, height] = this.labelSize(id)
      const axis = get(x, id)
      nth(fill, track).push(
        { x0: axis - 0.6, x1: axis + 0.6, up: 0.6, down: 0.6 },
        {
          x0: axis + 1.1 + GAP,
          x1: axis + 0.6 + GAP + width,
          up: NAME_UP,
          down: height - NAME_UP,
        },
      )
    }
    for (const { id, note, first, x0, x1, track } of this.corridors) {
      const list = nth(fill, track)
      list.push({ x0, x1, up: 0.25, down: 0.25 })
      if (!note || this.brief) continue
      // заметка встанет под полосой за подписью её первого события
      const width = size(sizeKey.corridor(id))[0] + this.labelSize(first)[0]
      list.push({ x0, x1: x0 + width + 4, up: 0.25, down: 1.3 })
    }
    const names = model.stages.map((stage) => 0.45 + size(sizeKey.stage(stage.id))[1])
    const head = Math.max(0.45, ...names) + SPACE.strip
    const busy: Busy[] = []
    this.trackY = []
    for (const list of fill) {
      let at = Math.max(head + Math.max(...list.map((p) => p.up)), (this.trackY.at(-1) ?? -1) + 1)
      for (const p of list) {
        for (const other of busy) {
          if (touches(other, p.x0, p.x1)) at = Math.max(at, other.low + SPACE.strip + p.up)
        }
      }
      this.trackY.push(at)
      busy.push(...list.map((p) => ({ x0: p.x0, x1: p.x1, low: at + p.down })))
    }
    this.stripHeight =
      Math.max(head - SPACE.strip, ...busy.map((other) => other.low)) +
      SPACE.strip +
      (this.#more.get('') ?? 0)
    this.width = Math.max(
      this.width,
      ...[...this.track.keys()].map((id) => get(x, id) + 0.6 + GAP + this.labelSize(id)[0] + 0.8),
    )
  }

  // Подпись события в ряду вех — шире обычной, пока не мешают ножки и линии соседних событий.
  #widen() {
    for (const [id, x] of this.#stripX) {
      const next = [...this.#stripX.values()].filter((other) => other > x + 0.1)
      const right = Math.min(Number.POSITIVE_INFINITY, ...next) - 1
      const fits = STRIP_WIDTHS.find(
        (width) => x + 0.6 + GAP + this.#stripSize(id, width)[0] < right,
      )
      this.#wide.set(id, fits ?? nth(STRIP_WIDTHS, -1))
    }
  }

  // ---------- линии

  // Точки каждой линии: от контура знака до острия.
  #layLines() {
    const { model } = this
    this.lines = this.#router.routes.map((route): Line => {
      const { wire, start, end, cells } = route
      const points = straighten(cells.map(([x, y]): Point => [this.#x(x), this.#y(y, wire)]))
      const from = half(nodeOf(model, wire.from)) + GAP
      const to = half(nodeOf(model, wire.to)) + GAP
      const [x, y] = nth(points, 0)
      const [tipX, tipY] = nth(points, -1)
      points[0] = [x, y]
      if (start === 'strip') points[0] = [x, nth(this.trackY, get(this.track, wire.from)) + from]
      else if (start === 'table') points[0] = [this.#tableRight(wire.from) + GAP, y]
      else if (start === 'R') points[0] = [x + from, y]
      else points[0] = [x, start === 'U' ? y - from : y + from]
      points[points.length - 1] = end === 'R' ? [tipX - to, tipY] : [tipX, tipY - to]
      return { wire, points, arrow: true, gap: null }
    })
    for (const { wire, partner } of this.#router.twins) {
      const line = this.lines.find((own) => own.wire === partner)
      if (line) this.lines.push({ wire, points: beside(line.points), arrow: true, gap: null })
    }
    for (const wire of model.wires) {
      if (wire.kind !== 'touch') continue
      const [xa, ya] = this.place(wire.from)
      const [xb, yb] = this.place(wire.to)
      const down = yb > ya ? 1 : -1
      const straight: Segment = [
        [xa, ya + down * (this.#reach(wire.from, down) + GAP)],
        [xb, yb - down * (this.#reach(wire.to, -down) + GAP)],
      ]
      this.lines.push({
        wire,
        points: wire.slant ? this.#slant(straight, down) : [...straight],
        arrow: !wire.sync,
        gap: null,
      })
    }
    this.legs = [...model.attach].map(([event, point]) => {
      const [xa, ya] = this.place(event)
      const [xb, yb] = this.place(point)
      return {
        event,
        points: [
          [xa, ya + 0.6 + GAP],
          [xb, yb - this.#reach(point, -1) - GAP],
        ],
      }
    })
  }

  // До какого края знака доходит вертикаль: снизу — круг, сверху — ещё «шляпка».
  #reach(id: string, down: number): number {
    const node = nodeOf(this.model, id)
    return down < 0 && node.optional ? Math.max(half(node), HAT) : half(node)
  }

  #tableRight(id: string): number {
    const node = nodeOf(this.model, id)
    return this.place(id)[0] + half(node) + this.size(sizeKey.question(id))[0]
  }

  // Линия с задержкой — наклонная; прямая легла бы на чужой блок — наклон до столбца получателя, а дальше по
  // его столбцу.
  #slant([from, to]: Segment, down: number): Point[] {
    const blocks = this.model.placed.map((id): Box => {
      const [x, y] = this.place(id)
      const [width, height] = this.labelSize(id)
      const side = x + half(nodeOf(this.model, id))
      return [side, y + GAP, side + width, y + GAP + height]
    })
    const free = (end: Point) => !blocks.some((block) => hits([from, end], block, 0.2))
    if (free(to)) return [from, to]
    for (let y = to[1] - down * 0.25; (y - from[1]) * down > 1.25; y -= down * 0.25) {
      if (free([to[0], y])) return [from, [to[0], y], to]
    }
    return [from, [to[0], from[1] + down * 1.5], to]
  }
}

// Строка таблицы триггера: на сколько ниже линии ряда.
const tableRowDown = (index: number) => 1.5 + index

// Триггер с таблицей решений: его подпись шире других, и шаг за его столбцом — тоже.
const answers = (node: XpmNode) => node.type === 'trigger' && node.table !== undefined

function* pairs<T>(list: readonly T[]): Generator<readonly [T, T]> {
  for (const [index, item] of list.slice(1).entries()) yield [nth(list, index), item]
}

// Линии не нашлось пути — её проводят раньше других; не помогло — разрешают общее начало; не помогло и это — её
// проводят последней и поверх чужих линий.
function route(
  model: Model,
  col: ReadonlyMap<string, number>,
  depth: readonly number[],
  missed: Wire[],
): Router {
  let loose = false
  let first: Wire[] = []
  for (;;) {
    const router = new Router(model, col, depth, loose)
    const failed = router.run(first)
    if (!failed) return router
    if (!first.includes(failed) && first.length < RETRIES) {
      first.push(failed)
      continue
    }
    if (loose) return rough(model, col, depth, first, failed, missed)
    loose = true
    first = []
  }
}

// Последний прогон: линии без пути в сетке идут после остальных и поверх чужих линий. Порядок тот же, что у
// прогона, где не нашлось пути hopeless, — ей и сейчас его не найти: обычный поиск её пропускает. Пути нет и так —
// карта обходится без линии.
function rough(
  model: Model,
  col: ReadonlyMap<string, number>,
  depth: readonly number[],
  first: readonly Wire[],
  hopeless: Wire,
  missed: Wire[],
): Router {
  for (let skip: Wire | null = hopeless; ; skip = null) {
    const router = new Router(model, col, depth, true)
    const failed = router.run(first, true, skip)
    if (!failed) return router
    missed.push(...model.wires.splice(model.wires.indexOf(failed), 1))
  }
}

function merge(runs: readonly Run[]): Run[] {
  const merged: Run[] = []
  for (const run of runs) {
    const last = merged.at(-1)
    if (last && run.x0 < last.x1 + 0.01) {
      last.x1 = Math.max(last.x1, run.x1)
      for (const route of run.routes) last.routes.add(route)
    } else {
      merged.push(run)
    }
  }
  return merged
}

// Вторая линия пары «туда и обратно», которой нет своего места: путь первой в обратную сторону, сдвинутый вбок на
// TWIN. Ломаная прямоугольная: угол сдвигается вдоль обоих своих отрезков.
export function beside(points: readonly Point[]): Point[] {
  const back = points.toReversed()
  const side = ([x0, y0]: Point, [x1, y1]: Point): Point => {
    const length = Math.hypot(x1 - x0, y1 - y0) || 1
    return [((y1 - y0) / length) * TWIN, ((x0 - x1) / length) * TWIN]
  }
  return back.map((point, index) => {
    const before: Point = index > 0 ? side(nth(back, index - 1), point) : [0, 0]
    const after: Point = index < back.length - 1 ? side(point, nth(back, index + 1)) : [0, 0]
    return [point[0] + before[0] + after[0], point[1] + before[1] + after[1]]
  })
}

// Ломаная без повторов и без точек на прямой.
function straighten(points: readonly Point[]): Point[] {
  const distinct = points.filter((point, index) => {
    const before = points[index - 1]
    return !before || !near(before[0], point[0]) || !near(before[1], point[1])
  })
  return distinct.filter((point, index) => {
    const before = distinct[index - 1]
    const after = distinct[index + 1]
    if (!before || !after) return true
    const vertical = near(before[0], point[0]) && near(point[0], after[0])
    const level = near(before[1], point[1]) && near(point[1], after[1])
    return !vertical && !level
  })
}
