import type { Ref } from 'react'
import { cn } from '@/shared/lib'

interface SwitchProps {
  // Имя для чтеца: подпись стоит рядом — в строке свойств или у поля.
  label: string
  checked: boolean
  onChange: (next: boolean) => void
  ref?: Ref<HTMLInputElement>
}

// Переключатель: родной флажок с ролью switch — его называет чтец и ведёт пробел. Флажок прозрачный и шире дорожки:
// нажимают его, дорожка с ползунком — для глаза, кольцо фокуса — на ней.
export function Switch({ label, checked, onChange, ref }: SwitchProps) {
  return (
    <span className="relative inline-flex flex-none">
      <input
        ref={ref}
        type="checkbox"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute -inset-x-1.5 -inset-y-1.5 z-raised m-0 opacity-0 cursor-pointer"
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative w-switch h-icon-md rounded-switch border transition-colors',
          'after:absolute after:inset-y-0 after:left-0.5 after:my-auto after:size-knob after:rounded-switch after:transition-transform',
          'peer-focus-visible:outline-solid peer-focus-visible:outline-focus peer-focus-visible:outline-[length:var(--border-width-focus)] peer-focus-visible:outline-offset-[var(--border-offset-focus)]',
          checked
            ? 'border-accent bg-accent after:translate-x-icon-sm after:bg-knob-on'
            : 'border-strong bg-control after:bg-knob peer-hover:border-strong-hover peer-active:bg-control-active',
        )}
      />
    </span>
  )
}
