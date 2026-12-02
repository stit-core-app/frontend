// Клавиши холста, которые есть в коде, — строки раздела «Клавиши» по порядку реестра. Клавиша появилась в коде — её
// строка встаёт сюда.
export const CANVAS_KEYS = ['arrows', 'enter', 'esc', 'zoom', 'island'] as const

export type CanvasKey = (typeof CANVAS_KEYS)[number]

// В строке реестра клавиши — через запятую, короткие — через пробел: каждая станет своей kbd.
export const keysOf = (label: string): string[] => label.split(/,\s*|\s+/).filter(Boolean)
