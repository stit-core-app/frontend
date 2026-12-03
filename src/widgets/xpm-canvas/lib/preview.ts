import { channelChip, channelsOf } from './channels'
import { ARROW, ARROW_HALF, GAP, half, type Point, UNIT } from './geometry'
import type { MapLayout } from './layout'
import type { Model } from './model'
import { ZOOM_START } from './zoom'

// На экране не мельче этого, px: в миниатюре карта мелкая, и тонкое иначе пропадает.
const DOT = 1.5
const LINE = 1
// Штрих и точки линий — в пикселях экрана.
const DASH = [3, 2]
const DOTS = [1, 2]
// Дорожек первого вида в кадре — с первой, не больше шести.
const LANES = 6
// Подписи — как на общем виде карты, в px на 100 %: имя точки колонкой, имя дорожки у верха её ячейки, этап —
// прописными, плашка канала — словом в рамке под именем.
const NAME = { size: 19.2, line: 24, width: 256 }
const ROLE = { size: 14, left: 32, top: 8 }
const STAGE = 28
const CHIP = { size: 13, height: 23, pad: 6, gap: 4 }

// Подписи карты для миниатюры: имена дорожек и этапов и слова плашек каналов у узлов.
export interface PreviewWords {
  lanes: ReadonlyMap<string, string>
  stages: ReadonlyMap<string, string>
  chips: ReadonlyMap<string, readonly string[]>
}

export function previewWords(model: Model): PreviewWords {
  return {
    lanes: new Map(model.lanes.map(({ id, name }) => [id, name])),
    stages: new Map(model.stages.map(({ id, name }) => [id, name])),
    chips: new Map(
      [...model.nodes.values()].map((node) => [
        node.id,
        channelsOf(node.channels, model.channelInfo).map((channel) => channelChip(channel).word),
      ]),
    ),
  }
}

// Кадр миниатюры в d — первый вид карты: по высоте ряд этапов и дорожки до шести с первой, по ширине — от левого края
// карты в пропорции холста; карта у́же кадра — целиком.
export function previewFrame(layout: MapLayout, aspect: number) {
  const last = layout.lanes.slice(0, LANES).at(-1)
  const height = last ? Math.min(layout.height, last.bottom) : layout.height
  return { width: Math.min(layout.width, height * aspect), height }
}

// Строки имени колонкой не шире width: по словам, слово длиннее колонки — своей строкой.
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1)
    if (last !== undefined && context.measureText(`${last} ${word}`).width <= width) {
      lines[lines.length - 1] = `${last} ${word}`
    } else lines.push(word)
  }
  return lines
}

// Миниатюра карты — первый вид общим видом, как карта откроется: полосы дорожек, зоны, коридоры, линии с остриями и
// знаки, имена дорожек, этапов и точек и плашки каналов. Текст мелкий и не читается, но держит облик карты. Цвета —
// токены карты у самого холста.
export function drawPreview(canvas: HTMLCanvasElement, layout: MapLayout, words: PreviewWords) {
  const { clientWidth: width, clientHeight: height } = canvas
  const context = canvas.getContext('2d')
  if (!context || width === 0 || height === 0) return
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  const style = getComputedStyle(canvas)
  const color = (name: string) => style.getPropertyValue(name).trim()
  const frame = previewFrame(layout, width / height)
  // Не крупнее, чем карта открывается: кадр короткой карты мал, и в холсте она вышла бы крупнее, чем на экране.
  const scale = Math.min(width / frame.width, height / frame.height, ZOOM_START * UNIT)
  // В холсте — карта от левого верхнего угла, сколько войдёт; меньше холста — по центру.
  const shown = {
    width: Math.min(layout.width, width / scale),
    height: Math.min(layout.height, height / scale),
  }
  const at = (value: number) => value * scale
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)
  context.translate((width - at(shown.width)) / 2, (height - at(shown.height)) / 2)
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

  // Остриё тока — у конца линии, по её последнему отрезку; fill сам замыкает треугольник.
  context.setLineDash([])
  for (const { points } of flows) {
    const [x1, y1] = points.at(-1) ?? [0, 0]
    const [x0, y0] = points.at(-2) ?? [x1, y1]
    const long = Math.hypot(x1 - x0, y1 - y0)
    if (long === 0) continue
    const [dx, dy] = [(x1 - x0) / long, (y1 - y0) / long]
    context.fillStyle = ink
    context.beginPath()
    context.moveTo(at(x1), at(y1))
    context.lineTo(at(x1 - dx * ARROW - dy * ARROW_HALF), at(y1 - dy * ARROW + dx * ARROW_HALF))
    context.lineTo(at(x1 - dx * ARROW + dy * ARROW_HALF), at(y1 - dy * ARROW - dx * ARROW_HALF))
    context.fill()
  }

  // Ключевая точка — кругом, триггер и событие — ромбом; полые — вне контроля и ромбы.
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

  // Подписи — в px карты на 100 %: имя точки справа от знака, под ним плашки; имя дорожки — у верха её ячейки.
  const family = style.fontFamily
  context.save()
  context.scale(scale / UNIT, scale / UNIT)
  context.fillStyle = ink
  context.strokeStyle = ink
  context.textBaseline = 'top'
  context.font = `600 ${ROLE.size}px ${family}`
  for (const { id, top } of layout.lanes) {
    const name = words.lanes.get(id)
    if (name) context.fillText(name, ROLE.left, top * UNIT + ROLE.top)
  }
  context.font = `700 ${STAGE}px ${family}`
  for (const { kind, key, box } of layout.texts) {
    const name = kind === 'stage' ? words.stages.get(key) : undefined
    if (name) context.fillText(name.toLocaleUpperCase('ru'), box[0] * UNIT, box[1] * UNIT)
  }
  for (const { node, x, y } of layout.nodes) {
    const left = (x + half(node)) * UNIT
    let top = (y + GAP) * UNIT
    context.font = `700 ${NAME.size}px ${family}`
    for (const line of wrap(context, node.name, NAME.width)) {
      context.fillText(line, left, top)
      top += NAME.line
    }
    context.font = `${CHIP.size}px ${family}`
    let chip = left
    for (const word of words.chips.get(node.id) ?? []) {
      const wide = context.measureText(word).width + 2 * CHIP.pad
      context.strokeRect(chip, top + CHIP.gap, wide, CHIP.height)
      context.fillText(word, chip + CHIP.pad, top + CHIP.gap + CHIP.pad)
      chip += wide + CHIP.gap
    }
  }
  context.restore()
}
