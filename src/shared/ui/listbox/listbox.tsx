import { type KeyboardEvent, useRef, useState } from 'react'
import { cn } from '@/shared/lib'
import { CheckIcon } from '@/shared/ui/icon'
import { menuRow } from '@/shared/ui/menu'

export interface ListboxOption<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

interface ListboxProps<T extends string> {
  label: string
  options: readonly ListboxOption<T>[]
  value: readonly T[]
  onChange: (value: T[]) => void
  // Несколько выбранных — aria-multiselectable: пробел и нажатие ставят и снимают отметку.
  multiple?: boolean
  disabled?: boolean
}

const STEPS: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => Math.min(at + 1, count - 1),
  ArrowUp: (at) => Math.max(at - 1, 0),
  Home: () => 0,
  End: (_, count) => count - 1,
}

// Фокус ходит по пунктам (один в обходе Tab), как в превью ДС: кольцо — на пункте, а не на рамке.
// Выбранное — фоном и галочкой: один фон выбор не передаёт.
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
    const step = STEPS[event.key]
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
            className={cn(menuRow, 'aria-selected:bg-selected aria-disabled:text-disabled')}
          >
            <CheckIcon className={cn('text-icon', !selected && 'invisible')} />
            {option.label}
          </div>
        )
      })}
    </div>
  )
}
