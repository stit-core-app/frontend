import type { ChangeItem } from '@/entities/change'
import { refName, type XpmMap } from '@/entities/xpm-map'
import type { LoadPlan } from '../api/files'

export interface DiffRow {
  key: string
  where: string
  cabinet: string
  strategy: string
}

// Где: элемент словами и поле, если правка — поля.
function whereOf(map: XpmMap, { ref, field }: ChangeItem): string {
  const own = refName(map, ref)
  return field === undefined ? own : `${own} · ${field}`
}

// Значение словами: текст как есть, остальное — коротким JSON; значения нет — прочерк.
function shown(value: unknown): string {
  if (value === undefined || value === null) return '—'
  return typeof value === 'string' ? value : JSON.stringify(value)
}

// Разница кабинета и стратегии: перенос — у кабинета значение по журналу, в стратегии — по файлу; потери — то, чего в
// файлах нет.
export function diffRows(map: XpmMap, plan: LoadPlan): DiffRow[] {
  const transfer = plan.transfer.map((item, index) => ({
    key: `t${index}`,
    where: whereOf(map, item),
    cabinet: shown(item.before),
    strategy: shown(item.after),
  }))
  const losses = plan.losses.map((item, index) => ({
    key: `l${index}`,
    where: whereOf(map, item),
    cabinet: shown(item.before ?? item.after),
    strategy: shown(undefined),
  }))
  return [...transfer, ...losses]
}

// Перенос из файлов возможен, когда в файлах есть все правки кабинета.
export const canLoad = (plan: LoadPlan) => plan.case === 'load' || plan.case === 'load-or-overwrite'
