import { get, nth } from './access'
import {
  ARROW,
  type Box,
  GAP,
  HAT,
  HAT_TOP,
  half,
  hits,
  NAME_UP,
  near,
  overlaps,
  type Point,
  type Segment,
  type Size,
  segments,
} from './geometry'
import type { Layout, Line } from './layout'
import { type Model, nodeOf, rowIndex } from './model'
import { Nearby } from './nearby'
import { sizeKey, ZONE_WIDTHS } from './sizes'
import { LEFT, SPACE } from './space'

// Подпись и её место. key — id узла, этапа, зоны или коридора, номер линии или «дорожка/ряд».
export interface MapText {
  kind:
    | 'stage'
    | 'row'
    | 'corridor'
    | 'joint'
    | 'branch'
    | 'line'
    | 'delay'
    | 'channel'
    | 'zone'
    | 'unknown'
  key: string
  box: Box
  // Ширина подписи зоны в px — одна из ZONE_WIDTHS.
  width?: number
}

// Каким столбцам и какой дорожке не хватило места под подпись; пустая дорожка — ряд вех. need — размер подписи
// поперёк раздвигания, в d: у просвета — ширина, у дорожки — высота.
export interface Shortage {
  columns: number[]
  lane: string | null
  need: number
}

type Free = (box: Box, own?: Line, pad?: number, margin?: number) => boolean

const boxAt = (x: number, y: number, [width, height]: Size): Box => [x, y, x + width, y + height]

// Места подписей: без наложений друг на друга, на знаки, блоки и чужие линии. force — места не нашлось и после
// всех попыток раздвинуть карту: подпись встаёт у своего места как есть.
export class Labels {
  readonly texts: MapText[] = []
  readonly #layout: Layout
  readonly #force: boolean
  readonly #solid = new Nearby<Box>()
  readonly #segments = new Nearby<{ owner: Line | null; segment: Segment }>()

  constructor(layout: Layout, force: boolean) {
    this.#layout = layout
    this.#force = force
  }

  place(): Shortage | null {
    this.#layout.zones = this.#zones()
    this.#occupy()
    this.#stages()
    const strip = this.#corridors()
    if (strip) return strip
    this.#marks()
    this.#rows()
    const branches = this.#branches()
    if (branches) return branches
    return this.#lines() ?? this.#beside() ?? this.#zoneTexts() ?? this.#unknowns()
  }

  #put(text: MapText) {
    this.#block(text.box)
    this.texts.push(text)
  }

  readonly #free: Free = (box, own, pad = 0.12, margin = 0.16) =>
    !this.#solid.some(box, pad, (other) => overlaps(box, other, pad)) &&
    !this.#segments.some(
      box,
      margin,
      ({ owner, segment }) => (owner === null || owner !== own) && hits(segment, box, margin),
    )

  #block(box: Box) {
    this.#solid.add(box, box)
  }

  #line(owner: Line | null, segment: Segment) {
    const [[x0, y0], [x1, y1]] = segment
    const box: Box = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]
    this.#segments.add(box, { owner, segment })
  }

  #zones() {
    const { model, laneTop, laneBottom } = this.#layout
    return model.zones.flatMap((zone) => {
      const lanes = model.lanes.filter(({ id }) => !zone.lanes?.length || zone.lanes.includes(id))
      const first = lanes[0]
      const last = lanes.at(-1)
      if (!first || !last) return []
      const [a, b] = this.#layout.zoneColumns(zone.from, zone.to)
      const box: Box = [
        this.#layout.border('start', a),
        get(laneTop, first.id) + 0.3,
        this.#layout.border('end', b + 1),
        get(laneBottom, last.id) - 0.3,
      ]
      return [{ id: zone.id, unknown: zone.kind === 'белое пятно', lane: last.id, box }]
    })
  }

  // Что уже занято: знаки с блоками, линии, ножки вех, стрелки границ и края зон.
  #occupy() {
    const layout = this.#layout
    const { model } = layout
    for (const id of model.ids) {
      const node = nodeOf(model, id)
      const [x, y] = layout.place(id)
      const size = layout.labelSize(id)
      const side = half(node)
      const wide = node.optional ? Math.max(side, HAT) : side
      this.#block([x - wide, y - (node.optional ? HAT_TOP : side), x + wide, y + side])
      this.#block(
        layout.track.has(id)
          ? boxAt(x + side + GAP, y - NAME_UP, size)
          : boxAt(x + side, y + GAP, size),
      )
    }
    for (const line of layout.lines) {
      for (const segment of segments(line.points)) this.#line(line, segment)
    }
    for (const leg of layout.legs) this.#line(null, leg.points)
    for (const id of model.placed) {
      const node = nodeOf(model, id)
      const [x, y] = layout.place(id)
      const side = half(node)
      if (node.edge === 'начало') this.#edge([x - side - 1.75, y], [x - side - GAP, y])
      if (node.edge === 'продолжение') this.#edge([x + side + GAP, y], [x + side + 1.75, y])
    }
    for (const { box } of layout.zones) {
      const [left, top, right, bottom] = box
      this.#edge([left, top], [right, top])
      this.#edge([right, top], [right, bottom])
      this.#edge([right, bottom], [left, bottom])
      this.#edge([left, bottom], [left, top])
    }
  }

  #edge(from: Point, to: Point) {
    this.#line(null, [from, to])
  }

  #stages() {
    const layout = this.#layout
    for (const stage of layout.model.stages) {
      const x = layout.place(stage.from)[0] - half(nodeOf(layout.model, stage.from))
      const box = boxAt(x, 0.45, layout.size(sizeKey.stage(stage.id)))
      this.#put({ kind: 'stage', key: stage.id, box })
    }
  }

  // Заметка коридора — сразу под полосой, а занято — строкой ниже, в пределах ряда вех. Без подробностей заметок нет.
  #corridors(): Shortage | null {
    const layout = this.#layout
    for (const { id, note, x0, x1, track } of layout.corridors) {
      if (!note || layout.brief) continue
      const size = layout.size(sizeKey.corridor(id))
      const y = nth(layout.trackY, track)
      const end = Math.max(x1, x0 + size[0] + 3)
      const box = search(
        steps(y + 0.5, layout.stripHeight - 0.2 - size[1], 0.5, true).flatMap((top) =>
          steps(x0 + 0.85, end - size[0], 0.5).map((x) => boxAt(x, top, size)),
        ),
        this.#free,
      )
      if (!box && !this.#force) return { columns: [], lane: '', need: size[1] }
      this.#put({ kind: 'corridor', key: id, box: box ?? boxAt(x0 + 0.85, y + 0.5, size) })
    }
    return null
  }

  // Отметка участников — над точкой, чуть правее или выше, если там занято.
  #marks() {
    const layout = this.#layout
    for (const id of jointMarks(layout.model, (row) => layout.inRow(row)).keys()) {
      const node = nodeOf(layout.model, id)
      const [x, y] = layout.place(id)
      const size = layout.size(sizeKey.joint(id))
      const bottom = y - (node.optional ? HAT_TOP : half(node)) - GAP
      const boxes = [-half(node), 0.35, 0.6, 1, 1.6].flatMap((dx) =>
        [0, 0.5, 1].map((lift) => boxAt(x + dx, bottom - size[1] - lift, size)),
      )
      this.#put({ kind: 'joint', key: id, box: search(boxes, this.#free) ?? nth(boxes, 0) })
    }
  }

  // Имя ряда — над его первой точкой; без подробностей имён рядов нет.
  #rows() {
    const layout = this.#layout
    for (const [index, row] of layout.model.rows.entries()) {
      const first = layout.inRow(index)[0]
      if (!row.name || first === undefined || layout.brief) continue
      const key = `${row.lane}/${row.id}`
      const size = layout.size(sizeKey.row(row.lane, row.id))
      const [width] = size
      const side = half(nodeOf(layout.model, first))
      const [x, y] = layout.place(first)
      const boxes = [0.9, 1.2, 1.5, 1.8, 2.1, 2.4, 2.8, 3.2, 3.6].flatMap((dy) =>
        [-side, 0.35, 0.7, 1.4, 1.8, -width - 0.9, -width - 1.6, -width - 2.4, -width - 3.4].map(
          (dx) => boxAt(x + dx, y - dy - size[1], size),
        ),
      )
      const box = search(
        boxes.filter(([left]) => left > LEFT),
        this.#free,
      )
      this.#put({ kind: 'row', key, box: box ?? nth(boxes, 0) })
    }
  }

  // Подписи веток триггера — в разрыве у вершины ромба, у строки таблицы решений — сразу за таблицей. Линия строки
  // поворачивает в просвете за таблицей; подпись до поворота не уместилась — шире становится этот просвет.
  #branches(): Shortage | null {
    const { lines, col, size } = this.#layout
    const columns = new Set<number>()
    let need = 0
    for (const line of lines) {
      const { wire, points } = line
      if (!isBranch(line, this.#layout)) continue
      const [width, height] = size(sizeKey.line(wire.n))
      const [x, y] = nth(points, 0)
      const next = nth(points, 1)
      let box: Box = [x, y - height / 2, x + width, y + height / 2]
      if (!near(y, next[1])) {
        const top = next[1] > y ? y : y - height
        box = [x - width / 2, top, x + width / 2, top + height]
      }
      if (wire.row !== null && box[2] + GAP > next[0] && !this.#force) {
        columns.add(get(col, wire.from) + 1)
        need = Math.max(need, width)
        continue
      }
      line.gap = { segment: 0, box }
      this.#put({ kind: 'branch', key: String(wire.n), box })
    }
    return columns.size > 0 ? { columns: [...columns], lane: null, need } : null
  }

  // Подписи остальных линий — в разрыве линии. Не хватило места — шире становится просвет у правого конца.
  #lines(): Shortage | null {
    const { lines, col, size } = this.#layout
    const columns = new Set<number>()
    let need = 0
    const labelled = lines.filter((line) => line.wire.label && !isBranch(line, this.#layout))
    for (const line of labelled.toSorted((a, b) => a.points.length - b.points.length)) {
      const { wire } = line
      const own = size(sizeKey.line(wire.n))
      const gap = this.#spot(line, own) ?? (this.#force ? middle(line, own) : null)
      if (!gap) {
        const ends = [wire.from, wire.to].filter((id) => col.has(id))
        columns.add(Math.max(...ends.map((id) => get(col, id))))
        need = Math.max(need, own[0])
        continue
      }
      line.gap = gap
      this.#put({ kind: 'line', key: String(wire.n), box: gap.box })
    }
    return columns.size > 0 ? { columns: [...columns], lane: null, need } : null
  }

  // Задержка и канал — вдоль линии. Не хватило места — шире становится просвет, а у наклонной линии — выше
  // дорожка её верхнего конца: полого идущая линия сама занимает место подписи. Без подробностей у задержки — только
  // время, а канала, названного в подписи линии, нет.
  #beside(): Shortage | null {
    const layout = this.#layout
    const { lines, col, size, model } = layout
    const delayed = lines.filter(({ wire }) => wire.delay)
    const channelled = lines.filter(({ wire }) => wire.channel && !layout.quiet(wire))
    const texts = [
      ...delayed.map((line) => ({ line, kind: 'delay' as const })),
      ...channelled.map((line) => ({ line, kind: 'channel' as const })),
    ]
    for (const { line, kind } of texts) {
      const { n, from, to, slant } = line.wire
      const own = size(kind === 'delay' && layout.brief ? sizeKey.wait(n) : sizeKey[kind](n))
      const box = this.#along(line, own)
      if (!box && !this.#force) {
        const upper = rowIndex(model, from) < rowIndex(model, to) ? from : to
        return slant
          ? { columns: [], lane: nodeOf(model, upper).lane, need: own[1] }
          : { columns: [get(col, to)], lane: null, need: own[0] }
      }
      const [x, y] = nth(line.points, 0)
      this.#put({ kind, key: String(n), box: box ?? boxAt(x + 0.35, y, own) })
    }
    return null
  }

  // Подпись зоны — ближе к её левому верхнему углу; широкая — только если так она встаёт выше. Без подробностей —
  // только имя зоны.
  #zoneTexts(): Shortage | null {
    const layout = this.#layout
    const sizeOf = (id: string, width: number) =>
      layout.size(layout.brief ? sizeKey.zoneName(id) : sizeKey.zone(id, width))
    for (const { id, lane, box } of layout.zones) {
      const [left, top, right, bottom] = box
      let best: { far: number; box: Box; width: number } | null = null
      for (const width of layout.brief ? ZONE_WIDTHS.slice(0, 1) : ZONE_WIDTHS) {
        const size = sizeOf(id, width)
        for (const y of steps(top + GAP, bottom - GAP - size[1], 0.25)) {
          for (const x of steps(left + GAP, right - GAP - size[0], 0.25)) {
            const far = y - top + 0.5 * (x - left)
            if (best && far >= best.far) break
            const own = boxAt(x, y, size)
            const air: Box = [own[0] - 0.4, own[1] - SPACE.zoneUp, own[2] + 0.4, own[3] + 0.4]
            if (this.#free(own) && !this.#solid.some(air, 0, (other) => overlaps(air, other))) {
              best = { far, box: own, width }
              break
            }
          }
        }
      }
      if (!best && !this.#force) return { columns: [], lane, need: sizeOf(id, ZONE_WIDTHS[0])[1] }
      const width = best?.width ?? ZONE_WIDTHS[0]
      const own = sizeOf(id, width)
      this.#put({
        kind: 'zone',
        key: id,
        box: best?.box ?? boxAt(left + GAP, top + GAP, own),
        width,
      })
    }
    return null
  }

  // Знак «?» белого пятна — ближе к его середине.
  #unknowns(): Shortage | null {
    const size = this.#layout.size(sizeKey.unknown)
    const [width, height] = size
    for (const { id, lane, box, unknown } of this.#layout.zones) {
      if (!unknown) continue
      const [left, top, right, bottom] = box
      const center: Point = [(left + right - width) / 2, (top + bottom - height) / 2]
      let best: { far: number; box: Box } | null = null
      for (const x of steps(left + 0.5, right - 0.5 - width, 0.5)) {
        for (const y of steps(top + 0.5, bottom - 0.5 - height, 0.5)) {
          const far = Math.abs(x - center[0]) * 1.5 + Math.abs(y - center[1])
          if (best && far >= best.far) continue
          const own = boxAt(x, y, size)
          if (this.#free(own)) best = { far, box: own }
        }
      }
      if (!best && !this.#force) return { columns: [], lane, need: height }
      this.#put({ kind: 'unknown', key: id, box: best?.box ?? boxAt(...center, size) })
    }
    return null
  }

  // Место подписи в разрыве линии: горизонтали — от знака, куда линия входит, потом наклонная — у середины,
  // вертикали — ближе к началу.
  #spot(line: Line, size: Size): Line['gap'] {
    const parts = segments(line.points).map((segment, index) => ({ segment, index }))
    const flat = parts.filter(({ segment: [a, b] }) => near(a[1], b[1]))
    const steep = parts.filter(({ segment: [a, b] }) => near(a[0], b[0]))
    const sloped = parts.filter((part) => !flat.includes(part) && !steep.includes(part))
    for (const { segment, index } of flat.toReversed()) {
      const box = this.#onLevel(line, segment, index, size)
      if (box) return { segment: index, box }
    }
    for (const { segment, index } of sloped) {
      const box = search(onSlope(segment, size), (own) => this.#free(own, line))
      if (box) return { segment: index, box }
    }
    for (const { segment, index } of steep) {
      const box = search(onPlumb(segment, size), (own) => this.#free(own, line))
      if (box) return { segment: index, box }
    }
    return null
  }

  #onLevel(line: Line, [[x0, y], [x1]]: Segment, index: number, size: Size): Box | null {
    const [width, height] = size
    const last = index === line.points.length - 2
    const from = Math.min(x0, x1) + (index > 0 || x0 > x1 ? 0.9 : 0.7)
    const to = Math.max(x0, x1) - (last && x1 > x0 ? 0.9 + ARROW : 0.9)
    const places = steps(from + GAP, to - GAP - width, 0.25, true)
    // ближе к знаку, куда линия входит; у длинной — к началу, рядом с тем, кто ждёт
    const forward = to - from > 24 ? x1 > x0 : x1 < x0
    const ordered = forward ? places : places.toReversed()
    for (const slim of [false, true]) {
      for (const x of ordered) {
        const box: Box = [x, y - height / 2, x + width, y + height / 2]
        // нет места рядом с блоком — подпись над ним
        const clear = slim
          ? this.#free([x, y - 0.24, x + width, y + 0.24], line, 0)
          : this.#free(box, line)
        if (clear && this.#free([x - 0.8, y - 0.1, x + width + 0.8, y + 0.1], line, 0, 0.05)) {
          return box
        }
      }
    }
    return null
  }

  // Место вдоль линии: у горизонтали — над ней, у вертикали и наклонной — сбоку, ближе к нижнему знаку.
  #along(line: Line, size: Size): Box | null {
    const [width, height] = size
    const back = nth(line.points, 0)[0] > nth(line.points, -1)[0]
    const parts = segments(line.points)
    for (const [[x0, y0], [x1, y1]] of parts) {
      if (!near(y0, y1)) continue
      const low = Math.min(x0, x1)
      const high = Math.max(x0, x1)
      const box = search(
        steps(low + 0.25, high + 0.01 - width, 0.25).flatMap((x) =>
          [0.2, 0.45].map((lift) =>
            boxAt(back ? low + high - x - width : x, y0 - lift - height, size),
          ),
        ),
        this.#free,
      )
      if (box) return box
    }
    const rising = parts.filter(([[, y0], [, y1]]) => !near(y0, y1))
    return search(
      [0.35, 0.6, 1, 1.5, 2.2, 3].flatMap((dx) =>
        [dx, -dx - width].flatMap((shift) =>
          rising.flatMap(([[x0, y0], [x1, y1]]) => {
            const count = Math.max(2, Math.floor(Math.abs(y1 - y0) / 0.25))
            const shares = steps(0, count, 1, true).map((k) => k / count)
            return (y1 > y0 ? shares.toReversed() : shares)
              .map((share) =>
                boxAt(x0 + (x1 - x0) * share + shift, y0 + (y1 - y0) * share - height / 2, size),
              )
              .filter(([, top, , bottom]) => top >= Math.min(y0, y1) && bottom <= Math.max(y0, y1))
          }),
        ),
      ),
      this.#free,
    )
  }
}

// Отметки участников над точками ряда: их имена, а у первой точки после совместных имён нет — там значок её
// дорожки.
export function jointMarks(
  model: Model,
  inRow: (row: number) => readonly string[],
): Map<string, readonly string[]> {
  const marks = new Map<string, readonly string[]>()
  for (const row of model.rows.keys()) {
    let current = ''
    for (const id of inRow(row)) {
      const node = nodeOf(model, id)
      if (node.type !== 'point') continue
      const names = (node.joint ?? []).map((x) => (typeof x === 'string' ? x : x.name))
      if (names.join() !== current) marks.set(id, names)
      current = names.join()
    }
  }
  return marks
}

const isBranch = ({ wire }: Line, { model }: Layout) =>
  wire.kind === 'flow' && wire.label !== '' && nodeOf(model, wire.from).type === 'trigger'

const search = (boxes: readonly Box[], fits: (box: Box) => boolean) =>
  boxes.find((box) => fits(box)) ?? null

// Значения от from до to с шагом step; inclusive — вместе с to.
function steps(from: number, to: number, step: number, inclusive = false): number[] {
  const values: number[] = []
  for (let value = from; inclusive ? value <= to : value < to; value += step) values.push(value)
  return values
}

function onSlope([[x0, y0], [x1, y1]]: Segment, size: Size): Box[] {
  return steps(8, 32, 1, true)
    .map((k) => k / 40)
    .sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5))
    .flatMap((share) =>
      [0.5, 0.35, 0.65, 0.2, 0.8].map((dx) =>
        boxAt(x0 + (x1 - x0) * share - size[0] * dx, y0 + (y1 - y0) * share - size[1] / 2, size),
      ),
    )
}

function onPlumb([[x, y0], [, y1]]: Segment, size: Size): Box[] {
  const [width, height] = size
  const places = steps(Math.min(y0, y1) + 0.9, Math.max(y0, y1) - 0.9 - height, 0.25, true)
  return (y1 < y0 ? places.toReversed() : places).flatMap((y) =>
    [width / 2, width - 0.8, 0.8, width * 0.7, width * 0.3].map((dx) => boxAt(x - dx, y, size)),
  )
}

// Середина самого длинного отрезка — место подписи, которой больше нигде нет места.
function middle(line: Line, size: Size): Line['gap'] {
  const parts = segments(line.points).map(([a, b], segment) => ({
    segment,
    length: Math.hypot(b[0] - a[0], b[1] - a[1]),
    box: boxAt((a[0] + b[0] - size[0]) / 2, (a[1] + b[1] - size[1]) / 2, size),
  }))
  return nth(
    parts.sort((a, b) => b.length - a.length),
    0,
  )
}
