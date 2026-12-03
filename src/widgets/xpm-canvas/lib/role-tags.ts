// Ярлычки дорожек у левого края окна карты: где стоит ярлычок каждой дорожки и виден ли он — по тому, что сейчас на
// экране. Прямоугольники — в px экрана.
export interface Rect {
  l: number
  t: number
  r: number
  b: number
}

export interface TagLane {
  // Полоса дорожки: от начала столбца имён до правого края карты.
  lane: Rect
  // Размер ярлычка.
  w: number
  h: number
  // Имя в столбце имён и его кегль на экране; имени нет — null.
  name: (Rect & { px: number }) | null
}

export interface TagPlace {
  x: number
  y: number
  on: boolean
  // Имя в столбце имён читается целиком: ярлычок не нужен.
  read: boolean
}

// Мельче 10 px имя не прочитать; ярлычок — на 6 px ниже верха видимой части полосы; до островка — не ближе 8 px.
export const TAG = { px: 10, gap: 6, free: 8 } as const

// view — видимая часть карты: без полосы этапов сверху и правой панели; blocks — что стоит поверх карты, ярлычок под
// это не заходит. Ярлычок — снаружи у начала дорожки, но не левее видимой части; виден, когда имени не прочитать, а
// в видимой части полосы ему хватает места.
export function roleTags(
  lanes: readonly TagLane[],
  view: Rect,
  blocks: readonly Rect[],
): TagPlace[] {
  return lanes.map(({ lane, w, h, name }) => {
    const x = Math.max(lane.l - w, view.l)
    const top = Math.max(lane.t, view.t)
    const tall = Math.min(lane.b, view.b) - top
    const right = Math.min(lane.r, view.r)
    const read =
      name !== null &&
      name.px > TAG.px - 0.01 &&
      name.l > view.l - 1 &&
      name.t > view.t - 1 &&
      name.r < view.r + 1 &&
      name.b < view.b + 1
    const own = top + Math.max(0, Math.min(TAG.gap, tall - h))
    let y = own
    let on =
      !read && tall > h - 0.01 && right - x > w - 0.01 && right - Math.max(lane.l, view.l) > TAG.gap
    for (let turn = 0; on && turn <= blocks.length; turn += 1) {
      const hit = blocks.find(
        (block) =>
          x < block.r + TAG.free &&
          x + w > block.l - TAG.free &&
          y < block.b + TAG.free &&
          y + h > block.t - TAG.free,
      )
      if (!hit) break
      // выше того, что поверх карты, но в своей полосе; некуда — ярлычка нет
      y = hit.t - TAG.free - h
      on = y >= top
    }
    return { x, y: on ? y : own, on, read }
  })
}

// Верх ярлычка, который даёт position: sticky: отступ от верха видимой части полосы, но не ниже её низа. Разницу с
// местом по правилу — обход островка — добавляет сдвиг.
export const stickyTop = (lane: Rect, view: Rect, h: number) =>
  Math.min(Math.max(lane.t, view.t) + TAG.gap, Math.max(lane.t + TAG.gap, lane.b - h))
