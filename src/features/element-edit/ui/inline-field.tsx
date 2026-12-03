import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'

interface InlineFieldProps {
  // Имя поля для чтеца: подпись свойства или «Имя точки».
  label: string
  value: string
  // Что сделать, если поле оставили пустым; без неё пустое значение снимает поле.
  required?: string | undefined
  // Предел текста в знаках и что сделать, если текст длиннее.
  limit?: { max: number; error: string } | undefined
  // Имя элемента в шапке — крупно, свойство — текстом тела.
  size?: 'section' | 'body'
  // Поле открыли нажатием: курсор сразу в нём.
  focus?: boolean | undefined
  onCommit: (next: string) => void
  // Из поля ушли — записав или нет.
  onLeave?: (() => void) | undefined
  // Поле нового пункта: запись его закрывает, Esc и уход ни с чем убирают без следа. Закрыли с клавиатуры — Enter или
  // Esc — фокус ждёт кнопка, которая поле открыла.
  onClose?: ((how: 'enter' | 'escape' | 'leave') => void) | undefined
}

// Поле на месте: нижняя линия видна всегда, режима правки нет. Enter и уход из поля пишут, Esc возвращает записанное,
// второй Esc выходит из поля. Пустое обязательное и длиннее предела не пишется: рамка, значок и что сделать.
export function InlineField({
  label,
  value,
  required,
  limit,
  size = 'body',
  focus = false,
  onCommit,
  onLeave,
  onClose,
}: InlineFieldProps) {
  const [draft, setDraft] = useState(value)
  const [shown, setShown] = useState(value)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  // Новый пункт закрыт: уход из поля после Enter и Esc его уже не пишет.
  const closed = useRef(false)
  const noteId = useId()
  // Значение пришло извне — правку отменили, карту обновили: поле показывает его.
  if (value !== shown) {
    setShown(value)
    setDraft(value)
    setError(null)
  }
  useEffect(() => {
    if (focus) box.current?.focus()
  }, [focus])

  // true — правка ушла; то же значение не пишется.
  const commit = () => {
    const next = draft.trim()
    const fault =
      next === '' ? required : limit && next.length > limit.max ? limit.error : undefined
    setError(fault ?? null)
    if (fault !== undefined || next === value) return false
    onCommit(next)
    return true
  }
  const close = (how: 'enter' | 'escape' | 'leave') => {
    closed.current = true
    onClose?.(how)
  }

  const key = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (commit() && onClose) close('enter')
      return
    }
    if (event.key !== 'Escape') return
    // Esc полю: лестница Esc панели его не видит.
    event.preventDefault()
    if (onClose) close('escape')
    else if (draft !== value || error !== null) {
      setDraft(value)
      setError(null)
    } else event.currentTarget.blur()
  }

  const leave = () => {
    if (closed.current) return
    if (onClose && draft.trim() === '') close('leave')
    else if (commit() && onClose) close('leave')
    onLeave?.()
  }

  return (
    <div className="flex flex-col gap-1 min-w-0">
      <textarea
        ref={box}
        aria-label={label}
        aria-invalid={error !== null}
        aria-describedby={error !== null ? noteId : undefined}
        rows={1}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={leave}
        onKeyDown={key}
        className={cn(
          'block w-full min-h-control px-1 py-1 resize-none field-sizing-content bg-transparent text-primary transition-colors [overflow-wrap:anywhere]',
          size === 'section' ? 'text-section' : 'text-body',
          error !== null
            ? 'border-2 border-emphasis rounded-control'
            : 'border border-transparent border-b-strong hover:border-b-strong-hover',
        )}
      />
      {error !== null && (
        <span id={noteId} className="flex items-start gap-1 text-caption text-primary">
          <Icon size="sm" className="mt-0.5">
            <circle cx="12" cy="12" r="9" />
            <path d="M15 9l-6 6M9 9l6 6" />
          </Icon>
          {error}
        </span>
      )}
    </div>
  )
}
