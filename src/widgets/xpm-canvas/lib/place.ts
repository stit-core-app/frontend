import type { XpmMap, XpmNode } from '@/entities/xpm-map'
import { layoutColumns } from './columns'
import type { MapLayout } from './layout'
import { buildModel, type Model, rowIndex } from './model'
import { LEFT } from './space'

// Место нового узла на листе: дорожка и столбец раскладки; x и y — середина знака, в d.
export interface Cell {
  lane: string
  column: number
  x: number
  y: number
}

// Свободные места: столбцы, где в первом ряду дорожки нет узла, и ещё один правее последнего столбца карты — на шаг
// столбцов вида.
// Узел без ряда встаёт в первый ряд своей дорожки. Столбец, который взаимодействие пересекает по пути между
// дорожками выше и ниже, не место: узел на пути линии раскладка отодвинет правее, а не туда, куда его поставили.
export function freeCells(model: Model, layout: MapLayout): Cell[] {
  const columns = layoutColumns(model)
  const axes = new Map<number, number>()
  const taken = crossed(model, columns)
  const lines = new Map<string, number>()
  for (const { node, x, y } of layout.nodes) {
    const column = columns.get(node.id)
    if (column === undefined) continue
    axes.set(column, x)
    if (!firstRow(model, node)) continue
    taken.add(`${node.lane}:${column}`)
    lines.set(node.lane, y)
  }
  const count = axes.size
  const { step } = layout
  const axis = (column: number) =>
    axes.get(column) ?? (count === 0 ? LEFT + step / 2 : (axes.get(count - 1) ?? LEFT) + step)
  return layout.lanes.flatMap((lane) =>
    Array.from({ length: count + 1 }, (_, column) => column)
      .filter((column) => !taken.has(`${lane.id}:${column}`))
      .map((column) => ({
        lane: lane.id,
        column,
        x: axis(column),
        y: lines.get(lane.id) ?? (lane.top + lane.bottom) / 2,
      })),
  )
}

const firstRow = (model: Model, node: XpmNode) =>
  model.rowOf.get(node.id) === model.rows.findIndex((row) => row.lane === node.lane)

// Места дорожек, через первый ряд которых в своём столбце идёт прямое взаимодействие.
function crossed(model: Model, columns: ReadonlyMap<string, number>): Set<string> {
  const places = new Set<string>()
  for (const { kind, slant, from, to } of model.wires) {
    const column = columns.get(from)
    if (kind !== 'touch' || slant || column === undefined || column !== columns.get(to)) continue
    const low = Math.min(rowIndex(model, from), rowIndex(model, to))
    const high = Math.max(rowIndex(model, from), rowIndex(model, to))
    for (const lane of model.lanes) {
      const first = model.rows.findIndex((row) => row.lane === lane.id)
      if (low < first && first < high) places.add(`${lane.id}:${column}`)
    }
  }
  return places
}

// Место под точкой листа: дорожка, в которую она попала (выше первой — первая, ниже последней — последняя), и
// ближайший к ней свободный столбец.
export function cellAt(cells: readonly Cell[], layout: MapLayout, x: number, y: number) {
  const lane = layout.lanes.find(({ bottom }) => y < bottom) ?? layout.lanes.at(-1)
  return nearest(
    cells.filter((cell) => cell.lane === lane?.id),
    x,
  )
}

// Стрелки по местам: влево и вправо — свободные столбцы дорожки, вверх и вниз — ближайший столбец соседней.
export function cellStep(
  cells: readonly Cell[],
  layout: MapLayout,
  from: Cell,
  key: string,
): Cell | null {
  const lane = layout.lanes.findIndex(({ id }) => id === from.lane)
  const own = cells.filter((cell) => cell.lane === from.lane)
  if (key === 'ArrowRight') return own.find((cell) => cell.column > from.column) ?? null
  if (key === 'ArrowLeft') return own.findLast((cell) => cell.column < from.column) ?? null
  const next = layout.lanes[lane + (key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0)]
  if (!next || next.id === from.lane) return null
  return nearest(
    cells.filter((cell) => cell.lane === next.id),
    from.x,
  )
}

// Новый узел рядом с выбранным: следующий свободный столбец его дорожки, а правее места нет — ближайший.
export function cellBeside(cells: readonly Cell[], lane: string, column: number): Cell | null {
  const own = cells.filter((cell) => cell.lane === lane)
  return own.find((cell) => cell.column > column) ?? own.at(-1) ?? null
}

function nearest(cells: readonly Cell[], x: number): Cell | null {
  return cells.reduce<Cell | null>(
    (best, cell) => (best && Math.abs(best.x - x) <= Math.abs(cell.x - x) ? best : cell),
    null,
  )
}

// Поле `at` нового узла: самый левый столбец, с которого узел без линий встаёт в столбец места. Номер столбца
// раскладки — не `at`: пустые столбцы между узлами раскладка убирает, поэтому `at` ищется пробой.
export function atFor(map: XpmMap, draft: XpmNode, column: number): number {
  const width = new Set(layoutColumns(buildModel(map)).values()).size
  // Дальше этого столбца раскладка узел не уводит: её предел — четыре столбца на узел сверх самого правого `at`.
  const top =
    4 * (map.nodes.length + 1) + Math.max(column, ...map.nodes.map((node) => node.at ?? 0))
  for (let at = column; at <= top; at += 1) {
    const after = layoutColumns(buildModel({ ...map, nodes: [...map.nodes, { ...draft, at }] }))
    const landed = after.get(draft.id)
    if (landed === column && new Set(after.values()).size === Math.max(width, column + 1)) return at
    if (landed !== undefined && landed > column) break
  }
  return column
}

// Новое место узла при переносе: дорожка места и `at`, с которым узел встаёт в столбец места. `at` ищется по карте без
// самого узла: его прежний столбец свободен.
export function movedTo(
  map: XpmMap,
  node: XpmNode,
  cell: Pick<Cell, 'lane' | 'column'>,
): { lane: string; at: number } {
  const rest = { ...map, nodes: map.nodes.filter((item) => item !== node) }
  return { lane: cell.lane, at: atFor(rest, { ...node, lane: cell.lane }, cell.column) }
}
