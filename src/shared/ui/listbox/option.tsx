import { cn } from '@/shared/lib'
import { CheckIcon } from '@/shared/ui/icon'
import { menuRow } from '@/shared/ui/menu'

export interface ListboxOption<T extends string> {
  value: T
  label: string
  // Вторая строка пункта — уточнение: чья это точка, какая у карты модальность. Входит в имя для чтеца.
  caption?: string
  disabled?: boolean
}

export const listSteps: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => Math.min(at + 1, count - 1),
  ArrowUp: (at) => Math.max(at - 1, 0),
  Home: () => 0,
  End: (_, count) => count - 1,
}

export const optionRow = cn(menuRow, 'aria-selected:bg-selected aria-disabled:text-disabled')

// Выбранное — фоном и галочкой: один фон выбор не передаёт; место галочки у невыбранного пустует.
export function OptionCheck({ selected }: { selected: boolean }) {
  return <CheckIcon className={cn('text-icon', !selected && 'invisible')} />
}
