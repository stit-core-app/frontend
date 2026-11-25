// Подавление в коде не действует: каждая форма директивы Biome и покрытия — ошибка local/no-suppression.

// biome-ignore lint/suspicious/noConsole: строкой
console.log('строкой')

// biome-ignore-start lint/suspicious/noConsole: диапазон
console.log('диапазон')
// biome-ignore-end lint/suspicious/noConsole: диапазон

/** biome-ignore lint/suspicious/noConsole: JSDoc-форма */
console.log('jsdoc')

/**
 * biome-ignore lint/suspicious/noConsole: многострочная JSDoc-форма
 */
console.log('многострочная')

// biome-ignore format: формат
export const unformatted = [1,2,3]

/* v8 ignore next */
export const next = 1

/* istanbul ignore next */
export const istanbul = 2

/* c8 ignore next */
export const c8 = 3

/* node:coverage ignore next */
export const node = 4

/** v8 ignore start */
export const jsdocRange = 5
/** v8 ignore stop */

// покрытие: v8 ignore start
export const middle = 6
// покрытие: v8 ignore stop

/* v8  ignore next */
export const twoSpaces = 7

// v8	ignore next
export const tab = 8

/* v8
   ignore next */
export const newline = 9

/* istanbul  ignore file */

// start и stop покрытия ast-v8-to-istanbul ищет в любой строке исходника — и в строковом литерале.
export const rangeStart = 'v8 ignore start'
export const rangeStop = `v8 ignore stop`
