// Масштаб окна полотна: раскладка всегда на 100 %, окно показывает её в масштабе. Поля вокруг карты — в
// пикселях экрана: полотно двигается свободно, карта не прилипает к краям окна.
export const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2] as const
export const ZOOM_MIN = 0.1
export const ZOOM_MAX = 2
export const ZOOM_START = 0.75
export const FIELD_X = 1600
export const FIELD_Y = 1000
// Отступ карты от края окна в начальном виде и при «Вся карта».
export const VIEW_PAD = 24

export interface Point {
  x: number
  y: number
}

export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

export const zoomPercent = (z: number) => Math.round(z * 100)

// Следующая ступень крупнее или мельче — клавиши «+» и «−»: ближайшая к текущему масштабу в нужную сторону.
export function zoomStep(z: number, direction: 1 | -1): number {
  const next =
    direction > 0
      ? ZOOM_STEPS.find((step) => step > z + 0.001)
      : [...ZOOM_STEPS].reverse().find((step) => step < z - 0.001)
  return next ?? (direction > 0 ? ZOOM_MAX : ZOOM_MIN)
}

// Ctrl и колесо: масштаб меняется плавно, пропорционально прокрутке колеса.
export const wheelZoom = (z: number, deltaY: number) => clampZoom(z * Math.exp(-deltaY * 0.002))

// «Вся карта»: карта целиком в окне с отступом, не крупнее 100 %.
export function fitZoom(
  view: { width: number; height: number },
  map: { width: number; height: number },
) {
  const z = Math.min(
    (view.width - 2 * VIEW_PAD) / map.width,
    (view.height - 2 * VIEW_PAD) / map.height,
    1,
  )
  return clampZoom(z)
}

// Точка карты в пикселях на 100 % под точкой окна.
export const mapPointAt = (scroll: Point, at: Point, z: number): Point => ({
  x: (scroll.x + at.x - FIELD_X) / z,
  y: (scroll.y + at.y - FIELD_Y) / z,
})

// Прокрутка, при которой точка карты стоит под точкой окна в масштабе z.
export const scrollFor = (mapPoint: Point, at: Point, z: number): Point => ({
  x: FIELD_X + mapPoint.x * z - at.x,
  y: FIELD_Y + mapPoint.y * z - at.y,
})

// Кривая перехода вида — motion-easing-standard ДС, cubic-bezier(0.4, 0, 0.2, 1): по доле времени — доля пути.
export function easeStandard(time: number): number {
  if (time <= 0) return 0
  if (time >= 1) return 1
  let low = 0
  let high = 1
  for (let turn = 0; turn < 30; turn += 1) {
    const middle = (low + high) / 2
    if (bezier(0.4, 0.2, middle) < time) low = middle
    else high = middle
  }
  return bezier(0, 1, (low + high) / 2)
}

// Координата кривой Безье с концами 0 и 1 и опорами first и second в точке s.
const bezier = (first: number, second: number, s: number) =>
  3 * first * s * (1 - s) ** 2 + 3 * second * s ** 2 * (1 - s) + s ** 3
