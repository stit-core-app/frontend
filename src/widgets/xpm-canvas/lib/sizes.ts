import type { Size } from './geometry'

// Размеры текстов карты в d меряет браузер; раскладка берёт их по ключу.
export type SizeOf = (key: string) => Size

export const sizeKey = {
  // подпись узла вместе с блоком под ней
  label: (id: string) => `label:${id}`,
  // то же у события в ряду вех: блок шире
  strip: (id: string, width: number) => `strip-${width}:${id}`,
  // подпись без подробностей: имя и плашки каналов
  brief: (id: string) => `brief:${id}`,
  // имя триггера с таблицей решений справа
  question: (id: string) => `question:${id}`,
  joint: (id: string) => `joint:${id}`,
  line: (n: number) => `line:${n}`,
  channel: (n: number) => `channel:${n}`,
  delay: (n: number) => `delay:${n}`,
  // задержка без подробностей: только время
  wait: (n: number) => `wait:${n}`,
  stage: (id: string) => `stage:${id}`,
  row: (lane: string, row: string) => `row:${lane}/${row}`,
  // имя дорожки в ячейке столбца имён, с пометкой «внешний»; без подробностей — без неё
  lane: (id: string) => `lane:${id}`,
  laneBrief: (id: string) => `lane-brief:${id}`,
  corridor: (id: string) => `corridor:${id}`,
  zone: (id: string, width: number) => `zone-${width}:${id}`,
  // подпись зоны без подробностей: только имя
  zoneName: (id: string) => `zone-name:${id}`,
  unknown: 'unknown',
} as const

// Ширина подписи события в ряду вех и подписи зоны — на выбор, в px на 100 %.
export const STRIP_WIDTHS = [640, 448, 256] as const
export const ZONE_WIDTHS = [256, 384, 512, 704] as const
