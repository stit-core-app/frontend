import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { cn } from '@/shared/lib'

interface IconButtonProps
  extends Omit<ComponentProps<'button'>, 'className' | 'aria-label' | 'disabled' | 'children'> {
  // Имя для чтеца — подпись действия, без неё кнопку не понять.
  label: string
  // Малая — для «Закрыть» в уведомлении.
  size?: 'md' | 'sm'
  // Главная — заливка тушью, как у главной кнопки: «Добавить» на островке.
  primary?: boolean
  // Недоступная — aria-disabled, а не disabled: она остаётся в порядке Tab, причину ей даёт подсказка.
  disabled?: boolean
  children: ReactNode
}

// Раскрытая кнопка меню или поповера и включённый режим — фоном нажатия; кнопка панели без aria-haspopup плашки
// не получает: открытая панель — не открытое меню.
const TONE = {
  plain:
    'text-icon hover:bg-control-hover active:bg-control-active aria-pressed:bg-control-active [&[aria-haspopup][aria-expanded=true]]:bg-control-active',
  primary:
    'bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active [&[aria-haspopup][aria-expanded=true]]:bg-accent-active',
}

export function IconButton({
  label,
  size = 'md',
  primary = false,
  disabled = false,
  type = 'button',
  onClick,
  children,
  ...props
}: IconButtonProps) {
  const ignore = (event: MouseEvent<HTMLButtonElement>) => event.preventDefault()
  return (
    <button
      data-tip={label}
      {...props}
      type={type}
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={disabled ? ignore : onClick}
      className={cn(
        'relative inline-flex flex-none items-center justify-center rounded-control transition-colors',
        size === 'sm' ? 'size-control-sm' : 'size-control',
        disabled
          ? 'text-disabled cursor-default'
          : cn('cursor-pointer', TONE[primary ? 'primary' : 'plain']),
      )}
    >
      {children}
    </button>
  )
}
