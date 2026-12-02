import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib'

type TextInputProps = Omit<ComponentProps<'input'>, 'className'>

// Поле — одна нижняя линия, без заливки и радиуса: рамка по кругу — признак ошибки, и только её.
export function TextInput(props: TextInputProps) {
  return <input {...props} className={cn('h-control', fieldLine(props))} />
}

type LineState = Pick<ComponentProps<'input'>, 'disabled' | 'readOnly' | 'aria-invalid'>

// Классы рамки взаимоисключающие: cn только склеивает, и две утилиты одного свойства решал бы порядок CSS.
export function fieldLine({
  disabled = false,
  readOnly = false,
  'aria-invalid': invalid,
}: LineState) {
  const quiet = disabled || readOnly
  return cn(
    'w-full px-4 text-body transition-colors placeholder:text-secondary',
    invalid === true || invalid === 'true'
      ? 'border-2 border-emphasis rounded-control'
      : cn(
          'border border-transparent',
          quiet ? 'border-b-subtle' : 'border-b-strong hover:border-b-strong-hover',
        ),
    disabled ? 'text-disabled' : readOnly ? 'text-secondary' : 'text-primary',
  )
}
