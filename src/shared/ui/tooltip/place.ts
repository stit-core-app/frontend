export type TipPlace = 'above' | 'below' | 'right'

interface Box {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

interface Size {
  width: number
  height: number
}

// От края окна подсказка держится на этом отступе.
const EDGE = 8

// Где встать подсказке: над элементом, у шапки — под ним, у левой панели и меню — справа через gap. Над элементом
// места нет — встаёт под ним; из окна не выходит.
export function placeTip(box: Box, tip: Size, place: TipPlace, view: Size, gap: number) {
  const clampX = (x: number) => Math.max(EDGE, Math.min(x, view.width - EDGE - tip.width))
  const clampY = (y: number) => Math.max(EDGE, Math.min(y, view.height - EDGE - tip.height))
  if (place === 'right') {
    return { x: clampX(box.right + gap), y: clampY(box.top + (box.height - tip.height) / 2) }
  }
  const x = clampX(box.left + (box.width - tip.width) / 2)
  const above = box.top - gap - tip.height
  const y = place === 'below' || above < EDGE ? box.bottom + gap : above
  return { x, y: clampY(y) }
}
