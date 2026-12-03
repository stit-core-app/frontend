import { half, type Point } from './geometry'
import type { MapLayout } from './layout'

// На экране не мельче этого, px: в миниатюре карта мелкая, и тонкое иначе пропадает.
const DOT = 1.5
const LINE = 1
// Штрих и точки линий — в пикселях экрана.
const DASH = [3, 2]
const DOTS = [1, 2]

// Миниатюра карты — общий вид без текста, вся карта по центру холста: полосы дорожек, зоны, коридоры, линии и
// знаки. Цвета — токены карты у самого холста.
export function drawPreview(canvas: HTMLCanvasElement, layout: MapLayout) {
  const { clientWidth: width, clientHeight: height } = canvas
  const context = canvas.getContext('2d')
  if (!context || width === 0 || height === 0) return
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  const style = getComputedStyle(canvas)
  const color = (name: string) => style.getPropertyValue(name).trim()
  const scale = Math.min(width / layout.width, height / layout.height)
  const at = (value: number) => value * scale
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)
  context.translate((width - at(layout.width)) / 2, (height - at(layout.height)) / 2)
  const paper = color('--map-paper')
  const ink = color('--map-ink')
  context.lineWidth = LINE

  layout.lanes.forEach(({ top, bottom }, index) => {
    context.fillStyle = color(`--map-lane-${(index % 6) + 1}`)
    context.fillRect(0, at(top), at(layout.width), at(bottom - top))
  })

  for (const {
    unknown,
    box: [left, top, right, bottom],
  } of layout.zones) {
    context.fillStyle = unknown ? paper : color('--map-zone')
    context.fillRect(at(left), at(top), at(right - left), at(bottom - top))
    if (!unknown) continue
    context.strokeStyle = color('--map-note')
    context.setLineDash(DASH)
    context.strokeRect(at(left), at(top), at(right - left), at(bottom - top))
  }

  context.fillStyle = color('--map-corridor')
  for (const { x0, x1, y, open } of layout.corridors) {
    context.beginPath()
    context.moveTo(at(x0), at(y - 0.25))
    context.lineTo(at(x1), at(y - 0.25))
    if (open) context.lineTo(at(x1 + 0.5), at(y))
    context.lineTo(at(x1), at(y + 0.25))
    context.lineTo(at(x0), at(y + 0.25))
    context.fill()
  }

  // Ток — сплошной или штриховой линией, взаимодействие и ножки вех — точками.
  context.strokeStyle = ink
  const stroke = (paths: readonly (readonly Point[])[], dash: number[]) => {
    context.setLineDash(dash)
    context.beginPath()
    for (const points of paths) {
      points.forEach(([x, y], index) => {
        if (index === 0) context.moveTo(at(x), at(y))
        else context.lineTo(at(x), at(y))
      })
    }
    context.stroke()
  }
  const flows = layout.lines.filter(({ wire }) => wire.kind === 'flow')
  stroke(
    flows.filter(({ wire }) => !wire.dashed).map(({ points }) => points),
    [],
  )
  stroke(
    flows.filter(({ wire }) => wire.dashed).map(({ points }) => points),
    DASH,
  )
  stroke(
    [
      ...layout.lines.filter(({ wire }) => wire.kind !== 'flow').map(({ points }) => points),
      ...layout.legs,
    ],
    DOTS,
  )

  // Ключевая точка — кругом, триггер и событие — ромбом; полые — вне контроля и ромбы.
  context.setLineDash([])
  for (const { node, x, y } of layout.nodes) {
    const point = node.type === 'point'
    const r = Math.max(at(point ? 0.5 : half(node)), DOT)
    context.beginPath()
    if (point) context.arc(at(x), at(y), r, 0, 2 * Math.PI)
    else {
      context.moveTo(at(x), at(y) - r)
      context.lineTo(at(x) + r, at(y))
      context.lineTo(at(x), at(y) + r)
      context.lineTo(at(x) - r, at(y))
      context.closePath()
    }
    const solid = point && node.control !== 'вне контроля'
    context.fillStyle = solid ? ink : paper
    context.fill()
    if (!solid) context.stroke()
  }
}
