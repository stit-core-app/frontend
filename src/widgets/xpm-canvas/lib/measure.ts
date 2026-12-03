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

// Начертания и наборы знаков текстов слоя — до замера, прямое и курсив: курсив подписей и «₽», которых на экране ещё
// не было, иначе начнут грузиться только с замером, и размеры выйдут по запасному шрифту. Без шрифтов браузера — null.
export function loadFonts(layer: HTMLElement): Promise<unknown> | null {
  const fonts: FontFaceSet | undefined = document.fonts
  if (!fonts) return null
  const family = getComputedStyle(layer).fontFamily
  const text = layer.textContent
  return Promise.allSettled([
    fonts.load(`16px ${family}`, text),
    fonts.load(`italic 16px ${family}`, text),
  ])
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
