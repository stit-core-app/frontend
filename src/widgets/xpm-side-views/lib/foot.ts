// Табличка с легендой на листе — вид панели, увеличенный в FOOT_K: текст — 0,9 d, как у имён дорожек, вместо 14 px
// панели; d — 32 px на 100 %. Размеры ниже — px листа на 100 %.
export const FOOT_K = (0.9 * 32) / 14
const TABLE = 280 * FOOT_K
const GAP = 40 * FOOT_K
// Колонка легенды «образец — смысл» с образцом не уже 30 px панели и промежуток между колонками.
const COLUMN = 164 * FOOT_K
const COLUMN_GAP = 10 * FOOT_K

// Ширина легенды в столько колонок, если образцы не шире 30 px панели: плашки каналов её расширяют.
export function legendWidth(columns: number): number {
  return columns * COLUMN + (columns - 1) * COLUMN_GAP
}

// Колонок легенды — сколько помещается: табличка с легендой вместе не шире трети карты. Не помещается и одна — одна:
// кегль не уменьшается.
export function footColumns(width: number): number {
  const room = width / 3 - TABLE - GAP
  for (const columns of [4, 3, 2] as const) {
    if (legendWidth(columns) <= room) return columns
  }
  return 1
}
