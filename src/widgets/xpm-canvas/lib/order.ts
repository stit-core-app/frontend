import type { XpmMap } from '@/entities/xpm-map'
import { layoutColumns } from './columns'
import { buildModel } from './model'

// Узлы слева направо, как на холсте: по столбцам раскладки, в столбце — по порядку файла.
export function nodeOrder(map: XpmMap): string[] {
  const columns = layoutColumns(buildModel(map))
  return [...columns.keys()].toSorted((a, b) => (columns.get(a) ?? 0) - (columns.get(b) ?? 0))
}
