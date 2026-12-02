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

// Кольцо загрузки — по краю цветом нажатия, дуга — цветом подписи, как у Spinner.
const SPIN: Record<ButtonVariant, string> = {
  primary: 'border-accent-active border-t-on-accent',
  secondary: 'border-subtle border-t-icon',
  tertiary: 'border-subtle border-t-icon',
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
    'relative inline-flex flex-none items-center justify-center gap-2 h-control px-4 rounded-control border text-body-strong whitespace-nowrap no-underline transition-colors',
    disabled ? cn('cursor-default', DISABLED[variant]) : cn('cursor-pointer', VARIANT[variant]),
  )
}

interface ButtonProps extends Omit<ComponentProps<'button'>, 'className'> {
  // Главная — одна на область; рядом — вторичные, «Повторить» и «Отменить» — третьи.
  variant?: ButtonVariant
  // Кнопка, которая ждёт сама, — запись, вход: подпись спрятана, ширина та же, нажать нельзя, а фокус остаётся на
  // ней — поэтому aria-disabled, а не disabled. Слово статуса ставит рядом потребитель, в живой области.
  loading?: boolean
}

export function Button({
  variant = 'secondary',
  type = 'button',
  disabled = false,
  loading = false,
  onClick,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled}
      aria-disabled={loading || undefined}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      className={cn(buttonClass(variant, disabled), loading && 'pointer-events-none')}
    >
      <span className={cn('inline-flex items-center gap-2', loading && 'opacity-0')}>
        {children}
      </span>
      {loading && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-0 m-auto size-icon-sm rounded-full border-2 motion-safe:animate-spin',
            SPIN[variant],
          )}
        />
      )}
    </button>
  )
}
