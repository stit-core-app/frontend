import { type Box, GAP, half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'

// Этап на карте в px карты на 100 %: граница начала и подпись этапа над первым столбцом.
export interface StageMark {
  id: string
  name: string
  x: number
  label: Box | null
}

export interface StageMarks {
  list: StageMark[]
  // Граница перед самым левым знаком карты: у этапа, который начинается с неё, границы не рисуют.
  first: number
  width: number
  height: number
}

// Граница этапа — на 0,25 d левее самого широкого знака первого столбца этапа: подпись этапа стоит у левого края знака
// его первого узла, а столбец — знаки, чьи середины рядом с ним.
export function stageMarks(layout: MapLayout, stages: Model['stages']): StageMarks {
  const left = ({ node, x }: MapLayout['nodes'][number]) => x - half(node)
  const column = (x: number) =>
    Math.min(...layout.nodes.filter((other) => Math.abs(other.x - x) < 0.6).map(left))
  const labels = new Map(
    layout.texts.filter(({ kind }) => kind === 'stage').map(({ key, box }) => [key, box]),
  )
  const list = stages
    .flatMap((stage) => {
      const from = layout.nodes.find(({ node }) => node.id === stage.from)
      if (!from) return []
      const box = labels.get(stage.id)
      return [
        {
          id: stage.id,
          name: stage.name,
          x: (column(from.x) - GAP) * UNIT,
          label: box
            ? ([box[0] * UNIT, box[1] * UNIT, box[2] * UNIT, box[3] * UNIT] as const)
            : null,
        },
      ]
    })
    .sort((a, b) => a.x - b.x)
  const first = layout.nodes.length > 0 ? Math.min(...layout.nodes.map(left)) - GAP : 0
  return { list, first: first * UNIT, width: layout.width * UNIT, height: layout.height * UNIT }
}

// Видимая часть окна карты в px его содержимого.
export interface View {
  left: number
  top: number
  right: number
  bottom: number
}

// Где карта в окне: левый верхний угол её листа в px содержимого окна и масштаб.
export interface Placement {
  x: number
  y: number
  zoom: number
}

export interface BandCut {
  id: string
  name: string
  // Отрезок этапа в px содержимого окна: от его границы до следующей, у последнего — до правого края карты.
  x0: number
  x1: number
  edge: boolean
}

// Отрезки этапов в окне: от масштаба и места карты, прокрутка их не двигает.
export function bandCuts(marks: StageMarks, at: Placement): BandCut[] {
  const x = (value: number) => at.x + value * at.zoom
  return marks.list.map((mark, index) => ({
    id: mark.id,
    name: mark.name,
    x0: x(mark.x),
    x1: x(marks.list[index + 1]?.x ?? marks.width),
    edge: index > 0 || mark.x > marks.first + 0.5,
  }))
}

export interface BandState {
  on: boolean
  // Имя в полосе по отрезку: отрезок виден хоть на 24 px, а подпись этапа на карте не читается.
  show: boolean[]
}

// Высота полосы и самое мелкое, что ещё читается: подпись мельче 10 px не прочитать, отрезок уже 24 px — без имени.
export const BAND_HEIGHT = 24
const READABLE = 10
const NARROW = 24

// Полоса этапов видна, когда подпись этапа на карте не прочитать: она мелкая или ушла из окна. Подпись у самого верха
// окна читается — полосы нет: полоса закрыла бы её наполовину, и имя было бы видно дважды.
export function stageBand(marks: StageMarks, at: Placement, view: View): BandState {
  const x = (value: number) => at.x + value * at.zoom
  const y = (value: number) => at.y + value * at.zoom
  const read = bandCuts(marks, at).map(({ x0, x1 }, index) => {
    const wide = Math.min(x1, view.right) - Math.max(x0, view.left) >= NARROW
    const label = marks.list[index]?.label ?? null
    // fine — подпись в окне целиком и не мелкая; below — она ещё и ниже места полосы
    const fine =
      label !== null &&
      (y(label[3]) - y(label[1])) / 1.25 > READABLE - 0.01 &&
      x(label[0]) > view.left - 0.5 &&
      x(label[2]) < view.right + 0.5 &&
      y(label[1]) > view.top - 0.5 &&
      y(label[3]) < view.bottom + 0.5
    const below = fine && y(label[1]) > view.top + BAND_HEIGHT - 0.5
    return { show: wide && !below, top: wide && fine && !below }
  })
  return {
    on: !read.some(({ top }) => top) && read.some(({ show }) => show),
    show: read.map(({ show }) => show),
  }
}
