import type { ReactNode } from 'react'
import { cn } from '@/shared/lib'

interface BadgeProps {
  // Значок перед словом: у столкновения — две встречные стрелки, а не цвет.
  icon?: ReactNode
  muted?: boolean
  children: ReactNode
}

// Плашка тоном, без контура: статусу плашка нужна только там, где человеку выбирать, остальные статусы — словом.
export function Badge({ icon, muted = false, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-tag bg-control-hover text-caption-strong whitespace-nowrap',
        muted ? 'text-secondary' : 'text-primary',
      )}
    >
      {icon}
      {children}
    </span>
  )
}

export const counterText = (count: number) => (count > 99 ? '99+' : String(count))

interface CounterProps {
  count: number
  // Слово для чтеца рядом с числом: «неразобранных: 5». Без него счётчик называет кнопка, у которой он стоит.
  label?: string
  // Значок 16 в правом верхнем углу иконки 32, выступает на 2 px.
  corner?: boolean
}

// Счётчик — число там, где ждут действия: нуля нет.
export function Counter({ count, label, corner = false }: CounterProps) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden={label === undefined}
      className={cn(
        'inline-flex items-center justify-center rounded-tag bg-counter text-on-counter text-caption-strong tabular-nums',
        corner
          ? 'absolute -top-0.5 -right-0.5 min-w-icon-sm h-icon-sm px-0.5 pointer-events-none'
          : 'min-w-icon-md h-icon-md px-1',
      )}
    >
      <span aria-hidden="true">{counterText(count)}</span>
      {label !== undefined && <span className="sr-only">{label}</span>}
    </span>
  )
}
