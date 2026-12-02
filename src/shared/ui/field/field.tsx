import { type ReactNode, useId } from 'react'
import { cn } from '@/shared/lib'

export interface FieldControlProps {
  id: string
  'aria-invalid': boolean
  'aria-describedby': string | undefined
}

interface FieldProps {
  label: string
  hint?: string
  error?: string | undefined
  disabled?: boolean
  children: (control: FieldControlProps) => ReactNode
}

// Ошибка встаёт на место подсказки и всегда втроём — рамка поля, значок и текст: один цвет её не передаёт.
export function Field({ label, hint, error, disabled = false, children }: FieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const invalid = error !== undefined
  const quiet = disabled ? 'text-disabled' : 'text-secondary'

  return (
    <div className="flex flex-col gap-1 w-field max-w-full">
      <label htmlFor={id} className={cn('text-caption', quiet)}>
        {label}
      </label>
      {children({
        id,
        'aria-invalid': invalid,
        'aria-describedby': invalid || hint !== undefined ? noteId : undefined,
      })}
      {invalid ? (
        <span id={noteId} className="flex items-start gap-1 text-caption text-primary">
          <svg
            className="flex-none mt-0.5 size-icon-sm"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M15 9l-6 6M9 9l6 6" />
          </svg>
          {error}
        </span>
      ) : (
        hint !== undefined && (
          <span id={noteId} className={cn('text-caption', quiet)}>
            {hint}
          </span>
        )
      )}
    </div>
  )
}
