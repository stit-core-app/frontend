import { append, get, nth } from './access'
import { Heap } from './heap'
import { type Direction, legWire, type Model, nodeOf, rowIndex, type Wire } from './model'

// Дорожек сетки: в просвете между столбцами, над рядом, под блоками ряда.
const GUTTER = 6
const OVER = 4
const UNDER = 2
// Цена поворота, пересечения чужой линии и предел глубины ряда для поиска, в d.
const BEND = 3
const CROSS = 40
const DEEP = 24
// Запасной путь линии, которой в сетке нет места: по чужой линии и с поворотом на ней — можно, но дорого.
const ALONG = 160
const TURN_ON = 80
// Притяжение к своему знаку в просвете: шаг по дорожке просвета дешевле своей длины на столько, умноженное на номер
// дорожки. Поиск пути оценивает остаток пути снизу: длиной, уменьшенной на самое большое притяжение.
const PULL = 0.0005
const SURE = 1 - PULL * (GUTTER - 1)

// Вертикали сетки: G — дорожка просвета перед столбцом c, V — ось знаков, S — у правого края знака.
interface GridX {
  type: 'G' | 'V' | 'S'
  c: number
  k: number
  at: number
}

// Горизонтали: TOP — ряд вех, U — над рядом, H — линия ряда, T — строки таблицы триггера, F — под блоками.
interface GridY {
  type: 'TOP' | 'U' | 'H' | 'T' | 'F'
  r: number
  k: number
  at: number
}

// Узел сетки: номера вертикали и горизонтали.
export type Cell = readonly [x: number, y: number]

// Откуда линия выходит: сторона знака, полоса вех или строка таблицы триггера.
export type Start = Direction | 'strip' | 'table'

export interface Route {
  wire: Wire
  cells: Cell[]
  start: Start
  // Как линия входит в знак: слева или, у возврата, сверху.
  end: 'R' | 'D'
}

interface Found {
  cells: Cell[]
  cost: number
}

interface Step {
  x: number
  y: number
  d: Direction
  // Цена пути до этой клетки.
  cost: number
  from: Step | null
}

const STEP: Record<Direction, Cell> = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] }
const OPPOSITE: Record<Direction, Direction> = { R: 'L', L: 'R', U: 'D', D: 'U' }
const DIRECTIONS: readonly Direction[] = ['R', 'L', 'U', 'D']
const level = (d: Direction) => d === 'R' || d === 'L'

// Линии тока — поиском пути по сетке «просветы между столбцами × ряды». Вертикали идут в просветах, у правого
// края знака (только вверх) и из вершин ромба. loose — запасной вариант, когда иначе пути нет: сплошная и
// штриховая линии одного знака могут начинаться вместе.
export class Router {
  readonly xs: GridX[] = []
  readonly ys: GridY[] = []
  readonly routes: Route[] = []
  // Последний прогон: линии с запасным путём поверх чужих и вторые линии пар «туда и обратно» — рядом с первой.
  readonly rough: Wire[] = []
  readonly twins: { wire: Wire; partner: Wire }[] = []
  readonly #model: Model
  readonly #col: ReadonlyMap<string, number>
  readonly #loose: boolean
  readonly #xi = new Map<string, number>()
  readonly #yi = new Map<string, number>()
  // Узел клетки «ряд × столбец»; ключ — число: поиск пути спрашивает его на каждом шаге.
  readonly #at = new Map<number, string>()
  // Линии в клетках сетки и на её рёбрах; ключи — числа: поиск пути смотрит сюда на каждом шаге.
  readonly #points = new Map<number, { wire: Wire; kind: 'h' | 'v' | 'x' }[]>()
  readonly #edges = new Map<number, Wire[]>()

  constructor(
    model: Model,
    col: ReadonlyMap<string, number>,
    depth: readonly number[],
    loose = false,
  ) {
    this.#model = model
    this.#col = col
    this.#loose = loose
    const count = Math.max(...col.values()) + 1
    let x = 0
    for (let c = 0; c <= count; c += 1) {
      for (let k = 0; k < GUTTER; k += 1) {
        this.#addX({ type: 'G', c, k, at: x })
        x += 1
      }
      if (c === count) break
      x += 1
      this.#addX({ type: 'V', c, k: 0, at: x })
      this.#addX({ type: 'S', c, k: 0, at: x + 1.25 })
      x += 9
    }
    let y = 0
    this.#addY({ type: 'TOP', r: 0, k: 0, at: y })
    model.rows.forEach((_, r) => {
      y += 2
      for (let k = OVER - 1; k >= 0; k -= 1) {
        this.#addY({ type: 'U', r, k, at: y })
        y += 1
      }
      y += 1
      this.#addY({ type: 'H', r, k: 0, at: y })
      const tables = model.placed.filter((id) => rowIndex(model, id) === r).map(tableRows(model))
      for (let k = 0; k < Math.max(0, ...tables); k += 1) {
        this.#addY({ type: 'T', r, k, at: y + 1.5 + k })
      }
      y += Math.min(Math.max(nth(depth, r), 4), DEEP)
      for (let k = 0; k < UNDER; k += 1) {
        y += 1
        this.#addY({ type: 'F', r, k, at: y })
      }
    })
    for (const id of model.placed) this.#at.set(this.#spot(rowIndex(model, id), get(col, id)), id)
    this.#hold()
  }

  x(type: GridX['type'], c: number, k = 0): number {
    return get(this.#xi, `${type}${c}.${k}`)
  }

  y(type: GridY['type'], r: number, k = 0): number {
    return get(this.#yi, `${type}${r}.${k}`)
  }

  // Пути всех линий: сначала first, потом короткие в своём ряду и длинные. Ответ — линия, которой не нашлось
  // пути, или null. fallback — последний прогон: линии без пути в сетке идут после остальных и поверх чужих линий;
  // hopeless — линия, которой пути в сетке, как уже известно, нет: обычным поиском её не ищут.
  run(first: readonly Wire[] = [], fallback = false, hopeless: Wire | null = null): Wire | null {
    const used = new Map<string, Direction[]>()
    const begun = new Map<string, number>()
    const flows = this.#model.wires.filter((wire) => wire.kind === 'flow')
    const rank = new Map(
      flows.map((wire) => [wire, [first.includes(wire) ? 0 : 1, ...this.#rank(wire), wire.n]]),
    )
    flows.sort((a, b) => compare(get(rank, a), get(rank, b)))
    const later: Wire[] = []
    for (const wire of flows) {
      const route = wire === hopeless ? null : this.#route(wire, used, begun, false)
      if (route) this.#commit(route)
      else if (fallback) later.push(wire)
      else return wire
    }
    for (const wire of later) {
      // пара «туда и обратно» без места: вторая линия идёт рядом с первой, своим путём ей не нужно
      const partner = this.routes.find(
        ({ wire: other }) =>
          other.from === wire.to && other.to === wire.from && later.includes(other),
      )
      if (partner) {
        this.twins.push({ wire, partner: partner.wire })
        continue
      }
      const route = this.#route(wire, used, begun, true)
      if (!route) return wire
      this.#commit(route)
      this.rough.push(wire)
    }
    return null
  }

  #addX(line: GridX) {
    this.#xi.set(`${line.type}${line.c}.${line.k}`, this.xs.length)
    this.xs.push(line)
  }

  #addY(line: GridY) {
    this.#yi.set(`${line.type}${line.r}.${line.k}`, this.ys.length)
    this.ys.push(line)
  }

  #cell(x: number, y: number): number {
    return y * this.xs.length + x
  }

  #edge([x0, y0]: Cell, [x1, y1]: Cell): number {
    return 2 * this.#cell(Math.min(x0, x1), Math.min(y0, y1)) + (y0 === y1 ? 1 : 0)
  }

  #node(r: number, c: number): string | undefined {
    return this.#at.get(this.#spot(r, c))
  }

  #spot(r: number, c: number): number {
    return r * this.xs.length + c
  }

  // Вертикали, которые уже стоят: взаимодействия и ножки вех.
  #hold() {
    const model = this.#model
    for (const wire of model.wires) {
      if (wire.kind !== 'touch') continue
      const rows = [rowIndex(model, wire.from), rowIndex(model, wire.to)]
      const x = this.x('V', get(this.#col, wire.to))
      this.#occupy(x, this.y('H', Math.min(...rows)), this.y('H', Math.max(...rows)), wire)
      if (!wire.slant) continue
      // наклонная часть — в просвете перед получателем
      const gutter = this.x('G', get(this.#col, wire.to), GUTTER / 2)
      for (let k = 0; k < OVER; k += 1) {
        const y = this.y('U', rowIndex(model, wire.from), k)
        append(this.#points, this.#cell(gutter, y), { wire, kind: 'v' })
      }
    }
    for (const [event, point] of model.attach) {
      const x = this.x('V', get(this.#col, point))
      this.#occupy(x, 0, this.y('H', rowIndex(model, point)), legWire(event, point))
    }
  }

  #occupy(x: number, from: number, to: number, wire: Wire) {
    for (let y = from; y <= to; y += 1) {
      append(this.#points, this.#cell(x, y), { wire, kind: 'v' })
      if (y < to) append(this.#edges, this.#edge([x, y], [x, y + 1]), wire)
    }
  }

  #rank(wire: Wire): [number, number] {
    const model = this.#model
    if (model.strip.includes(wire.from)) return [4, 0]
    const columns = Math.abs(get(this.#col, wire.to) - get(this.#col, wire.from))
    const rows = Math.abs(rowIndex(model, wire.to) - rowIndex(model, wire.from))
    const length = columns * 10 + rows
    if (wire.back) return [2, length]
    if (rows === 0 && columns <= 2) return [0, length]
    return [columns <= 4 ? 1 : 3, length]
  }

  #route(
    wire: Wire,
    used: Map<string, Direction[]>,
    begun: Map<string, number>,
    rough: boolean,
  ): Route | null {
    const model = this.#model
    const target = get(this.#col, wire.to)
    const goal: Cell = [this.x('V', target), this.y('H', rowIndex(model, wire.to))]
    if (model.strip.includes(wire.from)) {
      // событие на полосе: вниз из ряда вех; вторая линия того же события выходит там же
      const own = begun.get(wire.from)
      const gutters = own === undefined ? range(GUTTER).map((k) => this.x('G', target, k)) : [own]
      const starts = gutters.map((x, k) => ({ cell: [x, 0] as const, cost: 0.001 * (GUTTER - k) }))
      const found = this.#find(wire, starts, 'D', goal, false, rough)
      if (!found) return null
      begun.set(wire.from, nth(found.cells, 0)[0])
      return { wire, cells: found.cells, start: 'strip', end: 'R' }
    }
    const column = get(this.#col, wire.from)
    const row = rowIndex(model, wire.from)
    if (wire.row !== null) {
      const cell: Cell = [this.x('G', column + 1), this.y('T', row, wire.row)]
      const found = this.#find(wire, [{ cell, cost: 0 }], 'R', goal, false, rough)
      return found && { wire, cells: found.cells, start: 'table', end: 'R' }
    }
    const cell: Cell = [this.x('V', column), this.y('H', row)]
    const fromTop = wire.back && !this.#topBusy(wire.to)
    let best: (Found & { exit: Direction }) | null = null
    for (const exit of this.#exits(wire, used.get(wire.from) ?? [])) {
      wire.vertex = exit === 'R' ? null : exit
      const found = this.#find(wire, [{ cell, cost: 0 }], exit, goal, fromTop, rough)
      if (found && (!best || found.cost < best.cost)) best = { ...found, exit }
    }
    if (!best) return null
    wire.vertex = best.exit === 'R' ? null : best.exit
    append(used, wire.from, best.exit)
    const entry = nth(best.cells, -2)[1] === nth(best.cells, -1)[1] ? 'R' : 'D'
    return { wire, cells: best.cells, start: best.exit, end: entry }
  }

  // Стороны знака, из которых может выйти линия: у точки и события — правая, у триггера — свободные вершины.
  #exits(wire: Wire, used: readonly Direction[]): readonly Direction[] {
    if (nodeOf(this.#model, wire.from).type !== 'trigger') return ['R']
    const free = (['D', 'R', 'U'] as const).filter((d) => !used.includes(d))
    if (wire.back && free.includes('U')) return ['U']
    return free.length > 0 ? free : ['D', 'R', 'U']
  }

  // Верх знака занят: ножка вехи, «шляпка», участники или взаимодействие с дорожкой выше.
  #topBusy(id: string): boolean {
    const model = this.#model
    const node = nodeOf(model, id)
    const row = rowIndex(model, id)
    return (
      [...model.attach.values()].includes(id) ||
      node.optional === true ||
      node.joint !== undefined ||
      model.wires.some(
        (wire) =>
          wire.kind === 'touch' &&
          [wire.from, wire.to].includes(id) &&
          rowIndex(model, wire.from === id ? wire.to : wire.from) < row,
      )
    )
  }

  // Нельзя стоять в этой клетке сетки, идя в направлении d: на её месте знак или блок под ним.
  #blocked(x: GridX, y: GridY, d: Direction, ends: readonly string[]): boolean {
    if (x.type === 'G') return false
    if (y.type === 'TOP') return level(d)
    const id = this.#node(y.r, x.c)
    if (id === undefined || y.type === 'F') return false
    if (y.type === 'H') return !ends.includes(id)
    if (y.type === 'T') return true
    return x.type === 'S' && !level(d) && nodeOf(this.#model, id).joint !== undefined
  }

  // Можно ли идти по вертикали между соседними горизонталями.
  #vertical(x: GridX, upper: GridY, lower: GridY, wire: Wire, fromTop: boolean): boolean {
    if (x.type === 'G') return true
    if (x.type === 'V') {
      return (
        (x.c === this.#col.get(wire.from) && wire.vertex !== null) ||
        (x.c === this.#col.get(wire.to) && fromTop)
      )
    }
    // ниже линии ряда у правого края знака — блок точки
    if ((lower.type === 'T' || lower.type === 'F') && this.#node(lower.r, x.c) !== undefined) {
      return false
    }
    return upper.type !== 'H' || this.#node(upper.r, x.c) === undefined
  }

  // Могут ли линии идти вместе: они выходят из одного места или входят в один знак.
  #together(a: Wire, b: Wire, begin: boolean, final: boolean): boolean {
    if (b.kind !== 'flow') return false
    const alike = a.dashed === b.dashed
    const source = a.from === b.from && a.row === b.row && a.vertex === b.vertex
    if (source && (alike || (this.#loose && begin))) return true
    return a.to === b.to && (alike || final)
  }

  // A* по состояниям «клетка и направление»: очередь — по цене пути и оценке остатка, расстоянию до цели по сетке.
  // Шаг стоит не меньше SURE своей длины, поэтому оценка не завышает и первый путь к цели — самый дешёвый. rough —
  // запасной путь: чужая линия не запрещает шаг, а делает его дорогим.
  #find(
    wire: Wire,
    starts: readonly { cell: Cell; cost: number }[],
    exit: Direction,
    goal: Cell,
    fromTop: boolean,
    rough: boolean,
  ): Found | null {
    const model = this.#model
    const source = this.#col.get(wire.from)
    const target = get(this.#col, wire.to)
    const ownRow = this.y('H', rowIndex(model, wire.from))
    const targetRow = this.y('H', rowIndex(model, wire.to))
    const up = source !== undefined && targetRow < ownRow
    const own = source === undefined ? -1 : ownRow
    const prefer = up && wire.label ? targetRow : own
    const lastBegin = source === undefined ? -1 : this.x('G', source + 1, GUTTER - 1)
    const firstFinal = this.x('G', target)
    const ends = [wire.from, wire.to]
    const seen = new Uint8Array(DIRECTIONS.length * this.xs.length * this.ys.length)
    const state = (x: number, y: number, d: Direction) =>
      DIRECTIONS.length * this.#cell(x, y) + DIRECTIONS.indexOf(d)
    const goalX = nth(this.xs, goal[0]).at
    const goalY = nth(this.ys, goal[1]).at
    const rest = (x: number, y: number) =>
      SURE * (Math.abs(nth(this.xs, x).at - goalX) + Math.abs(nth(this.ys, y).at - goalY))
    const heap = new Heap<Step>()
    for (const { cell, cost } of starts) {
      heap.push(cost + rest(...cell), { x: cell[0], y: cell[1], d: exit, cost, from: null })
    }

    for (let item = heap.pop(); item; item = heap.pop()) {
      const step = item.value
      const { x, y, d, from, cost: weight } = step
      if (seen[state(x, y, d)]) continue
      seen[state(x, y, d)] = 1
      if (x === goal[0] && y === goal[1] && from && (d === 'R' || (fromTop && d === 'D'))) {
        return { cells: trace(step), cost: weight }
      }
      const before = from ? (this.#edges.get(this.#edge([from.x, from.y], [x, y])) ?? []) : []
      for (const next of DIRECTIONS) {
        if (next === OPPOSITE[d] || (!from && next !== d)) continue
        const [dx, dy] = STEP[next]
        const gridX = this.xs[x + dx]
        const gridY = this.ys[y + dy]
        if (!gridX || !gridY || seen[state(x + dx, y + dy, next)]) continue
        const here = nth(this.ys, y)
        // возврат идёт влево только над своим рядом
        if (
          wire.back &&
          next === 'L' &&
          !(here.type === 'U' && here.r === rowIndex(model, wire.from))
        ) {
          continue
        }
        if (!level(next)) {
          const [upper, lower] = next === 'U' ? [gridY, here] : [here, gridY]
          if (!this.#vertical(gridX, upper, lower, wire, fromTop)) continue
        }
        if (this.#blocked(gridX, gridY, next, ends)) continue
        const there = gridY.type === 'H' ? this.#node(gridY.r, gridX.c) : undefined
        const isGoal = x + dx === goal[0] && y + dy === goal[1]
        // не сквозь свой же знак; в знак — только слева
        if (gridX.type === 'V' && !isGoal && there !== undefined) continue
        if (gridX.type === 'S' && there === wire.to) continue
        const shared = this.#edges.get(this.#edge([x, y], [x + dx, y + dy])) ?? []
        const begin = y === ownRow && next === 'R' && x < lastBegin
        const final = y === targetRow && next === 'R' && firstFinal <= x
        const apart = shared.every((other) => this.#together(wire, other, begin, final))
        const cross = from ? this.#crossing(x, y, d, next, shared, before) : 0
        if ((!apart || cross === null) && !rough) continue
        const length = level(next)
          ? Math.abs(gridX.at - nth(this.xs, x).at) *
            (y === prefer ? 1 : here.type === 'F' ? 1.5 : 1.02)
          : Math.abs(gridY.at - here.at)
        // в просвете линия стоит ближе к своему знаку
        const pull =
          level(next) && gridX.type === 'G' && !wire.back
            ? PULL * (this.#loose && gridX.c !== target ? -gridX.k : gridX.k)
            : 0
        const bend = next === d ? 0 : BEND
        const extra = (cross ?? TURN_ON) + (apart ? 0 : ALONG)
        const cost = weight + (length - pull) + extra + bend
        heap.push(cost + rest(x + dx, y + dy), { x: x + dx, y: y + dy, d: next, cost, from: step })
      }
    }
    return null
  }

  // Цена чужих линий в этой клетке: пересечение под прямым углом дорого, касание и поворот на них нельзя (null).
  #crossing(
    x: number,
    y: number,
    d: Direction,
    next: Direction,
    shared: readonly Wire[],
    before: readonly Wire[],
  ): number | null {
    let cost = 0
    for (const { wire, kind } of this.#points.get(this.#cell(x, y)) ?? []) {
      if (shared.includes(wire) || before.includes(wire)) continue
      if (next !== d || kind !== (level(d) ? 'v' : 'h')) return null
      // слившиеся линии — одно пересечение
      if (!shared.some((other) => before.includes(other))) cost = CROSS
    }
    return cost
  }

  #commit(route: Route) {
    const { wire, cells } = route
    cells.forEach((cell, index) => {
      const before = cells[index - 1]
      const after = cells[index + 1]
      if (after) append(this.#edges, this.#edge(cell, after), wire)
      let kind: 'h' | 'v' | 'x' = 'x'
      if (before && after && before[1] === cell[1] && cell[1] === after[1]) kind = 'h'
      else if (before && after && before[0] === cell[0] && cell[0] === after[0]) kind = 'v'
      append(this.#points, this.#cell(...cell), { wire, kind })
    })
    this.routes.push(route)
  }
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index)

const tableRows = (model: Model) => (id: string) => {
  const node = nodeOf(model, id)
  return node.type === 'trigger' ? (node.table?.rows.length ?? 0) : 0
}

const compare = (a: readonly number[], b: readonly number[]) =>
  a.reduce((difference, value, k) => difference || value - nth(b, k), 0)

function trace(last: Step): Cell[] {
  const cells: Cell[] = []
  for (let step: Step | null = last; step; step = step.from) cells.push([step.x, step.y])
  return cells.reverse()
}
