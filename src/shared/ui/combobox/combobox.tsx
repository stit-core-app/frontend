import { type KeyboardEvent, useId, useState } from 'react'
import { cn } from '@/shared/lib'
import { ChevronIcon } from '@/shared/ui/icon'
import { type ListboxOption, listSteps, OptionSheet, optionId } from '@/shared/ui/listbox'
import { fieldLine } from '@/shared/ui/text-input'

interface ComboboxProps<T extends string> {
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string | undefined
  // Имя списка — та же подпись, что у поля: поле её берёт из <label> Field, список — отсюда.
  label: string
  options: readonly ListboxOption<T>[]
  value: T | undefined
  onChange: (value: T) => void
  // Необязательное поле: выбор снимают выбранным пунктом ещё раз и стёртым вводом. Нет — выбор только меняют.
  onClear?: (() => void) | undefined
  // Пусто по вводу — строка реестра текстов экрана.
  empty: string
  placeholder?: string
  disabled?: boolean
}

const lower = (text: string) => text.toLocaleLowerCase('ru')

// Совпадение — весом, а не цветом.
function marked(label: string, needle: string) {
  const at = lower(label).indexOf(needle)
  if (needle === '' || at < 0) return label
  return (
    <>
      {label.slice(0, at)}
      <b className="font-match">{label.slice(at, at + needle.length)}</b>
      {label.slice(at + needle.length)}
    </>
  )
}

// Поле ввода с подсказками — combobox: фокус остаётся в поле, пункт под стрелками назван в aria-activedescendant.
// Введённое живёт, пока не выбрали пункт: закрытие списка его не стирает.
export function Combobox<T extends string>({
  label,
  options,
  value,
  onChange,
  onClear,
  empty,
  placeholder,
  disabled = false,
  ...field
}: ComboboxProps<T>) {
  const sheet = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<T>()
  // Введённое после выбора; нет его — в поле имя выбранного, а в списке все пункты.
  const [typed, setTyped] = useState<string>()
  const needle = lower(typed ?? '')
  const shown = options.filter((option) => lower(option.label).includes(needle))
  const reachable = shown.filter((option) => option.disabled !== true)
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
    setTyped(undefined)
    if (option === value && onClear) onClear()
    else onChange(option)
  }

  // Home и End у поля ввода — ход по тексту, по списку ходят только стрелки.
  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowUp' ? listSteps[event.key] : undefined
    if (step) {
      event.preventDefault()
      const at = reachable.findIndex((option) => option.value === (active ?? value))
      show(
        open && active !== undefined
          ? reachable[step(at, reachable.length)]?.value
          : (reachable[at] ?? reachable[0])?.value,
      )
      return
    }
    if (event.key === 'Enter' && active !== undefined) {
      event.preventDefault()
      choose(active)
    }
    // Escape закрытого поля — не его: его ждёт то, что снаружи, — окно или панель.
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
    }
  }

  return (
    <div className="relative flex items-center w-full">
      <input
        type="text"
        {...field}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={sheet}
        aria-activedescendant={open && active !== undefined ? optionId(sheet, active) : undefined}
        autoComplete="off"
        value={typed ?? chosen?.label ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => {
          const text = event.target.value
          setTyped(text)
          setOpen(true)
          setActive(undefined)
          if (text === '' && value !== undefined) onClear?.()
        }}
        onClick={() => {
          if (!open) show(undefined)
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
        className={cn(
          'h-control pr-10',
          fieldLine({ disabled, 'aria-invalid': field['aria-invalid'] }),
        )}
      />
      <ChevronIcon
        className={cn(
          'absolute right-3 pointer-events-none',
          disabled ? 'text-disabled' : 'text-icon-subtle',
          open && 'rotate-180',
        )}
      />
      <OptionSheet
        id={sheet}
        label={label}
        open={open}
        options={shown}
        selected={value}
        active={active}
        onChoose={choose}
        onKeyDown={onKeyDown}
        render={(option) => marked(option.label, needle)}
        empty={empty}
      />
    </div>
  )
}
