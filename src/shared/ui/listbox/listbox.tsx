import { type KeyboardEvent, useRef, useState } from 'react'
import { cn } from '@/shared/lib'
import { type ListboxOption, listSteps, OptionCheck, optionRow } from './option'

interface ListboxProps<T extends string> {
  label: string
  options: readonly ListboxOption<T>[]
  value: readonly T[]
  onChange: (value: T[]) => void
  // Несколько выбранных — aria-multiselectable: пробел и нажатие ставят и снимают отметку.
  multiple?: boolean
  disabled?: boolean
}

// Фокус ходит по пунктам (один в обходе Tab), как в превью ДС: кольцо — на пункте, а не на рамке.
export function Listbox<T extends string>({
  label,
  options,
  value,
  onChange,
  multiple = false,
  disabled = false,
}: ListboxProps<T>) {
  const rows = useRef(new Map<T, HTMLDivElement | null>())
  const [active, setActive] = useState<T>()
  const reachable = disabled ? [] : options.filter((option) => option.disabled !== true)
  const current = (
    reachable.find((option) => option.value === active) ??
    reachable.find((option) => value.includes(option.value)) ??
    reachable[0]
  )?.value
  const enabled = (option: T) => reachable.some((candidate) => candidate.value === option)

  const choose = (option: T) => {
    setActive(option)
    onChange(
      multiple
        ? value.includes(option)
          ? value.filter((chosen) => chosen !== option)
          : [...value, option]
        : [option],
    )
  }

  const onKeyDown = (event: KeyboardEvent, option: T) => {
    const step = listSteps[event.key]
    if (step) {
      event.preventDefault()
      const at = reachable.findIndex((candidate) => candidate.value === option)
      const next = reachable[step(at, reachable.length)]?.value
      if (next === undefined) return
      setActive(next)
      rows.current.get(next)?.focus()
      return
    }
    if ((event.key === ' ' || event.key === 'Enter') && enabled(option)) {
      event.preventDefault()
      choose(option)
    }
  }

  return (
    <div
      role="listbox"
      aria-label={label}
      aria-multiselectable={multiple || undefined}
      aria-disabled={disabled || undefined}
      className={cn(
        'flex flex-col w-popover max-w-full p-1 rounded-control border',
        disabled ? 'border-subtle bg-subtle' : 'border-strong bg-control',
      )}
    >
      {options.map((option) => {
        const selected = value.includes(option.value)
        return (
          <div
            key={option.value}
            ref={(node) => {
              rows.current.set(option.value, node)
            }}
            role="option"
            aria-selected={selected}
            aria-disabled={!enabled(option.value) || undefined}
            tabIndex={option.value === current ? 0 : -1}
            onClick={() => {
              if (enabled(option.value)) choose(option.value)
            }}
            onKeyDown={(event) => onKeyDown(event, option.value)}
            className={optionRow}
          >
            <OptionCheck selected={selected} />
            {option.label}
          </div>
        )
      })}
    </div>
  )
}
