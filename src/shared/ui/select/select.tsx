import { type KeyboardEvent, type Ref, useId, useState } from 'react'
import { cn } from '@/shared/lib'
import { ChevronIcon } from '@/shared/ui/icon'
import { type ListboxOption, listSteps, OptionSheet, optionId } from '@/shared/ui/listbox'
import { fieldLine } from '@/shared/ui/text-input'

interface SelectProps<T extends string> {
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string | undefined
  // Имя поля без <label>: подпись стоит рядом, например в строке свойств.
  'aria-label'?: string
  ref?: Ref<HTMLButtonElement>
  // Имя списка — та же подпись, что у поля: поле её берёт из <label> Field, список — отсюда.
  label: string
  options: readonly ListboxOption<T>[]
  value: T | undefined
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  // Фокус ушёл из поля: список закрывается, а владелец поля узнаёт, что из него ушли.
  onBlur?: () => void
  // Плашка — малый выбор внутри пункта списка: ширина по тексту, список раскрывается под ближайшим
  // позиционированным предком — строкой пункта, которую задаёт владелец.
  look?: 'field' | 'chip'
}

// Поле выбора без ввода — combobox: фокус остаётся в поле, пункт под стрелками назван в aria-activedescendant.
// Пробел и Enter ведёт поле само: родное нажатие кнопки открыло бы список заново.
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  ref,
  onBlur,
  look = 'field',
  ...field
}: SelectProps<T>) {
  const sheet = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<T>()
  const reachable = options.filter((option) => option.disabled !== true)
  const chosen = options.find((option) => option.value === value)

  const show = (to: T | undefined) => {
    setOpen(true)
    setActive(to)
    if (to !== undefined) {
      document.getElementById(optionId(sheet, to))?.scrollIntoView({ block: 'nearest' })
    }
  }
  const close = () => {
    setOpen(false)
    setActive(undefined)
  }
  const choose = (option: T) => {
    close()
    onChange(option)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const at = reachable.findIndex((option) => option.value === (active ?? value))
    const start = (reachable[at] ?? reachable[0])?.value
    const step = listSteps[event.key]
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (!open) show(start)
      else if (active === undefined) close()
      else choose(active)
      return
    }
    if (step) {
      event.preventDefault()
      const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp'
      show(!open && arrow ? start : reachable[step(at, reachable.length)]?.value)
      return
    }
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key === 'Tab') {
      if (active === undefined) close()
      else choose(active)
    }
  }

  const chip = look === 'chip'
  return (
    <div
      className={chip ? 'inline-flex items-center max-w-full' : 'relative flex items-center w-full'}
    >
      <button
        ref={ref}
        type="button"
        {...field}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={sheet}
        aria-activedescendant={open && active !== undefined ? optionId(sheet, active) : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show(undefined))}
        onKeyDown={onKeyDown}
        // Браузер, который жмёт кнопку отпущенным пробелом и при отменённом нажатии, открыл бы список снова.
        onKeyUp={(event) => {
          if (event.key === ' ') event.preventDefault()
        }}
        onBlur={() => {
          close()
          onBlur?.()
        }}
        className={
          chip
            ? 'inline-flex items-center gap-0.5 max-w-full min-h-control-sm pl-2 pr-1 rounded-tag border border-subtle bg-transparent text-caption text-primary text-left cursor-pointer transition-colors hover:bg-control-hover aria-expanded:bg-control-active disabled:cursor-default'
            : cn(
                'flex items-center h-control pr-10 text-left cursor-pointer disabled:cursor-default',
                fieldLine({ disabled, 'aria-invalid': field['aria-invalid'] }),
              )
        }
      >
        <span className={cn('truncate', chosen === undefined && 'text-secondary')}>
          {chosen?.label ?? placeholder}
        </span>
        {chip && <ChevronIcon className={cn('text-icon-subtle', open && 'rotate-180')} />}
      </button>
      {!chip && (
        <ChevronIcon
          className={cn(
            'absolute right-3 pointer-events-none',
            disabled ? 'text-disabled' : 'text-icon-subtle',
            open && 'rotate-180',
          )}
        />
      )}
      <OptionSheet
        id={sheet}
        label={label}
        open={open}
        options={options}
        selected={value}
        active={active}
        onChoose={choose}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
