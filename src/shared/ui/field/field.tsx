import { type ReactNode, useEffect, useId, useState } from 'react'
import { t } from '@/shared/i18n'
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
  // Поле с пределом: сколько знаков введено и сколько можно.
  counter?: { count: number; max: number }
  children: (control: FieldControlProps) => ReactNode
}

// Ошибка встаёт на место подсказки и всегда втроём — рамка поля, значок и текст: один цвет её не передаёт.
export function Field({ label, hint, error, disabled = false, counter, children }: FieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const invalid = error !== undefined
  const quiet = disabled ? 'text-disabled' : 'text-secondary'

  const note = invalid ? (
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
  )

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
      {counter === undefined ? (
        note
      ) : (
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">{note}</div>
          <Counter {...counter} />
        </div>
      )}
    </div>
  )
}

// Чтец слышит счётчик после паузы ввода, а не на каждый знак.
const PAUSE = 1000

// Счётчик знаков — справа под полем, когда введено 80 % предела и больше.
function Counter({ count, max }: { count: number; max: number }) {
  const shown = count * 5 >= max * 4
  const text = t('app.shell.field-counter.caption', { count, max })
  const [spoken, setSpoken] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(shown ? text : ''), PAUSE)
    return () => clearTimeout(timer)
  }, [shown, text])
  return (
    <>
      {shown && (
        <span aria-hidden="true" className="flex-none text-caption text-secondary tabular-nums">
          {text}
        </span>
      )}
      <span role="status" className="sr-only">
        {spoken}
      </span>
    </>
  )
}
