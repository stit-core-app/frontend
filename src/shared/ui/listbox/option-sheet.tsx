import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/shared/lib'
import { floating } from '@/shared/ui/popover'
import { type ListboxOption, OptionCheck, optionRow } from './option'

// Фокус документа остаётся в поле, пункт под стрелками лишь назван в aria-activedescendant — кольцо рисует сам пункт.
const activeRing =
  'data-active:outline-solid data-active:outline-focus data-active:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] data-active:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

export const optionId = (sheet: string, value: string) => `${sheet}-${value}`

interface OptionSheetProps<T extends string> {
  id: string
  label: string
  open: boolean
  options: readonly ListboxOption<T>[]
  selected: T | undefined
  active: T | undefined
  onChoose: (value: T) => void
  // Пункт фокуса не получает, клавиши ведёт поле: обработчик у пункта — тот же, что у поля.
  onKeyDown: (event: KeyboardEvent) => void
  render?: (option: ListboxOption<T>) => ReactNode
  empty?: string | undefined
}

// Список поля выбора — лист меню под полем, шириной поля и не выше поповера: дальше прокрутка.
export function OptionSheet<T extends string>({
  id,
  label,
  open,
  options,
  selected,
  active,
  onChoose,
  onKeyDown,
  render = (option) => option.label,
  empty,
}: OptionSheetProps<T>) {
  return (
    <div
      aria-hidden={!open}
      inert={!open}
      className={cn(floating(open, 'below'), 'right-0 p-1 max-h-popover overflow-y-auto')}
    >
      <div id={id} role="listbox" aria-label={label} className="flex flex-col gap-0.5">
        {options.map((option) => {
          const off = option.disabled === true
          return (
            <div
              key={option.value}
              id={optionId(id, option.value)}
              role="option"
              // Имя — подпись целиком: выделенное совпадение не дробит её для чтеца.
              aria-label={option.label}
              aria-selected={option.value === selected}
              aria-disabled={off || undefined}
              data-active={option.value === active || undefined}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (!off) onChoose(option.value)
              }}
              onKeyDown={onKeyDown}
              className={cn(optionRow, activeRing)}
            >
              <OptionCheck selected={option.value === selected} />
              {render(option)}
            </div>
          )
        })}
      </div>
      <p
        role="status"
        className="flex items-center h-row-menu px-2 text-body text-secondary empty:hidden"
      >
        {options.length === 0 ? empty : null}
      </p>
    </div>
  )
}
