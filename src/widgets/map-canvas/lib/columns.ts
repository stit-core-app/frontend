import { get } from './access'
import { type Model, rowIndex, type Wire } from './model'

type Pair = readonly [string, string]

const ends = (wires: readonly Wire[]): Pair[] => wires.map((wire) => [wire.from, wire.to])

// Столбцы узлов: узел правее всех, из кого в него входит ток, а при взаимодействии с задержкой — правее
// отправителя; концы взаимодействия без задержки — в одном столбце; `at` — самый левый допустимый; событие
// внутри коридора — правее его начала; в одном ряду у каждого столбца один узел.
export function layoutColumns(model: Model): Map<string, number> {
  const { wires, placed, attach } = model
  const start = new Map(model.ids.map((id) => [id, get(model.nodes, id).at ?? 0]))
  const limit = 4 * model.ids.length + Math.max(0, ...start.values())
  const order = new Map(model.ids.map((id, index) => [id, index]))
  const groups = tie(model)
  const pairs = ends(wires.filter((wire) => wire.kind === 'touch' && !wire.slant))
  const flows = wires.filter((wire) => wire.kind === 'flow')
  const rest: Pair[] = [
    ...ends(wires.filter((wire) => wire.delay)),
    ...model.corridors.map((x): Pair => [x.from, x.event]),
  ]
  const col = new Map(start)
  const at = (id: string) => get(col, id)
  const ahead = () => [...ends(flows.filter((wire) => !wire.back)), ...rest]

  // Правила столбцов по очереди, пока хоть одно сдвигает узел. Узел ушёл за предел — правила ходят по кругу.
  const relax = (rules: readonly Pair[]): Pair | null => {
    for (let moved = true; moved; ) {
      moved = false
      for (const [event, point] of attach) {
        if (at(event) !== at(point)) {
          col.set(event, at(point))
          moved = true
        }
      }
      for (const rule of rules) {
        const [a, b] = rule
        if (at(b) > at(a)) continue
        if (at(a) >= limit) return rule
        col.set(b, at(a) + 1)
        moved = true
      }
      for (const [a, b] of pairs) {
        if (at(a) === at(b)) continue
        const high = Math.max(at(a), at(b))
        col.set(a, high)
        col.set(b, high)
        moved = true
      }
    }
    return null
  }

  // Ток по кругу без отметки «возврат»: линия к узлу, который раньше по ходу карты, и есть возврат.
  for (let stuck = relax(ahead()); stuck; stuck = relax(ahead())) {
    const steps = [
      ...ahead(),
      ...pairs,
      ...pairs.map(([a, b]): Pair => [b, a]),
      ...[...attach].map(([event, point]): Pair => [point, event]),
    ]
    const loop = flows.find(
      (wire) =>
        !wire.back &&
        get(order, wire.to) < get(order, wire.from) &&
        reaches(wire.to, wire.from, steps),
    )
    if (!loop) throw new Error(`ток ходит по кругу: ${stuck.join(' → ')}`)
    loop.back = true
    for (const [id, column] of start) col.set(id, column)
  }

  for (let turn = 0; turn < limit * limit && bump(); turn += 1) relax(ahead())

  // Сдвинуть вправо один узел, который стоит на чужом месте.
  function bump(): boolean {
    const taken = new Set<string>()
    for (const id of placed) {
      const cell = `${rowIndex(model, id)}:${at(id)}`
      if (taken.has(cell)) {
        col.set(id, at(id) + 1)
        return true
      }
      taken.add(cell)
    }
    for (const [a, b] of pairs) {
      // взаимодействие не идёт сквозь чужой знак своего столбца
      const low = Math.min(rowIndex(model, a), rowIndex(model, b))
      const high = Math.max(rowIndex(model, a), rowIndex(model, b))
      const between = placed.find(
        (id) =>
          at(id) === at(a) &&
          low < rowIndex(model, id) &&
          rowIndex(model, id) < high &&
          get(groups, id) !== get(groups, a),
      )
      if (between !== undefined) {
        col.set(between, at(between) + 1)
        return true
      }
    }
    return false
  }

  const used = [...new Set(placed.map(at))].sort((a, b) => a - b)
  return new Map(placed.map((id) => [id, used.indexOf(at(id))]))
}

// Узлы, которые взаимодействия держат в одном столбце. Два узла одного ряда в столбец не встанут: взаимодействие,
// которое их туда тянет, рисуется наклонным.
function tie(model: Model): Map<string, Set<string>> {
  const groups = new Map(model.ids.map((id) => [id, new Set([id])]))
  for (const wire of model.wires) {
    if (wire.kind !== 'touch' || wire.slant) continue
    const a = get(groups, wire.from)
    const b = get(groups, wire.to)
    if (a === b) continue
    const rows = new Set([...a].map((id) => rowIndex(model, id)))
    if ([...b].some((id) => rows.has(rowIndex(model, id)))) {
      wire.slant = true
      continue
    }
    for (const id of b) {
      a.add(id)
      groups.set(id, a)
    }
  }
  return groups
}

function reaches(from: string, to: string, steps: readonly Pair[]): boolean {
  const seen = new Set([from])
  for (const id of seen) {
    for (const [a, b] of steps) if (a === id) seen.add(b)
  }
  return seen.has(to)
}
