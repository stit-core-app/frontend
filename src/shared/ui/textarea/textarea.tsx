import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib'
import { fieldLine } from '@/shared/ui/text-input'

type TextareaProps = Omit<ComponentProps<'textarea'>, 'className'>

// Линия и ошибка — как у TextInput; высота — от двух контролов и растёт с текстом, ручка тянет только вниз.
export function Textarea(props: TextareaProps) {
  return (
    <textarea
      {...props}
      className={cn(
        'block min-h-[calc(var(--size-control-md)*2)] py-2 resize-y field-sizing-content',
        fieldLine(props),
      )}
    />
  )
}
