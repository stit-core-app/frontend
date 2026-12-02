import { type Size, UNIT } from './geometry'

// У подписей узлов и зон ширина — по самой длинной строке: блок с переносами всегда во всю свою ширину, а место
// справа от коротких строк нужно линиям.
const TIGHT = /^(?:label|strip|brief|zone)/

// Размеры текстов скрытого слоя в d по ключам sizeKey.
export function measureTexts(layer: Element): Map<string, Size> {
  const sizes = new Map<string, Size>()
  for (const item of layer.querySelectorAll<HTMLElement>('[data-size]')) {
    const { size: key = '' } = item.dataset
    const { left, width, height } = item.getBoundingClientRect()
    const own = TIGHT.test(key) ? textRight(item, left) - left : width
    sizes.set(key, [own / UNIT, height / UNIT])
  }
  return sizes
}

// Правый край строк текста, пометок и таблиц.
function textRight(item: Element, left: number): number {
  const edges = [...item.querySelectorAll('span, table')].map((x) => x.getBoundingClientRect())
  const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode)
    edges.push(...range.getClientRects())
  }
  return Math.max(left, ...edges.map(({ right }) => right))
}
