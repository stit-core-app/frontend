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

// Где подсказке можно стоять: окно, а у карты — её видимая часть; left и top — от края окна.
interface Area extends Size {
  left?: number
  top?: number
}

// От края окна подсказка держится на этом отступе.
const EDGE = 8

// Где встать подсказке: над элементом, у шапки — под ним, у левой панели и меню — справа через gap. Над элементом
// места нет — встаёт под ним; из своего места (area) не выходит.
export function placeTip(box: Box, tip: Size, place: TipPlace, area: Area, gap: number) {
  const { left = 0, top = 0, width, height } = area
  const clampX = (x: number) => Math.max(left + EDGE, Math.min(x, left + width - EDGE - tip.width))
  const clampY = (y: number) => Math.max(top + EDGE, Math.min(y, top + height - EDGE - tip.height))
  if (place === 'right') {
    return { x: clampX(box.right + gap), y: clampY(box.top + (box.height - tip.height) / 2) }
  }
  const x = clampX(box.left + (box.width - tip.width) / 2)
  const above = box.top - gap - tip.height
  const y = place === 'below' || above < top + EDGE ? box.bottom + gap : above
  return { x, y: clampY(y) }
}
