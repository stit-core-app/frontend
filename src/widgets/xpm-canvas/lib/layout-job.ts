import type { XpmMap } from '@/entities/xpm-map'
import type { Size } from './geometry'
import { type Level, layoutMap } from './layout'
import { type PackedLayout, pack } from './layout-memory'

export interface LayoutRequest {
  key: string
  map: XpmMap
  sizes: ReadonlyMap<string, Size>
  level: Level
}

// Ответ расчёта: раскладка или сбой — текст ошибки для разработчика.
export type LayoutAnswer = { key: string; layout: PackedLayout } | { key: string; error: string }

// Расчёт раскладки — в воркере или, где его нет, в потоке экрана. Сбой раскладки — ответ, а не исключение: воркер
// отвечает на каждый запрос.
export function layOutJob({ key, map, sizes, level }: LayoutRequest): LayoutAnswer {
  try {
    return { key, layout: pack(layoutMap(map, (name) => sizes.get(name) ?? [0, 0], level)) }
  } catch (error) {
    return { key, error: String(error) }
  }
}
