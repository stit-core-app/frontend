import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib'

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary'

// Заливка главной — под прозрачным контуром: рамка того же цвета, что фон, и при наведении, и при нажатии.
const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-accent border-transparent text-on-accent hover:bg-accent-hover active:bg-accent-active',
  secondary:
    'bg-control border-strong text-primary hover:bg-control-hover active:bg-control-active',
  tertiary:
    'bg-transparent border-transparent text-primary hover:bg-control-hover active:bg-control-active',
}

const DISABLED: Record<ButtonVariant, string> = {
  primary: 'bg-subtle border-subtle text-disabled',
  secondary: 'bg-subtle border-subtle text-disabled',
  tertiary: 'bg-transparent border-transparent text-disabled',
}

// Классы недоступной и доступной — взаимоисключающие: cn только склеивает, а наведение не должно перекрасить
// недоступную. Размер и тень от наведения и нажатия не меняются.
export function buttonClass(variant: ButtonVariant, disabled = false) {
  return cn(
    'inline-flex flex-none items-center justify-center gap-2 h-control px-4 rounded-control border text-body-strong whitespace-nowrap no-underline transition-colors',
    disabled ? cn('cursor-default', DISABLED[variant]) : cn('cursor-pointer', VARIANT[variant]),
  )
}

interface ButtonProps extends Omit<ComponentProps<'button'>, 'className'> {
  // Главная — одна на область; рядом — вторичные, «Повторить» и «Отменить» — третьи.
  variant?: ButtonVariant
}

export function Button({
  variant = 'secondary',
  type = 'button',
  disabled = false,
  ...props
}: ButtonProps) {
  return (
    <button {...props} type={type} disabled={disabled} className={buttonClass(variant, disabled)} />
  )
}
