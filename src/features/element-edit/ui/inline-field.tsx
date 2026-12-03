import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { cn } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'

interface InlineFieldProps {
  // Имя поля для чтеца: подпись свойства или «Имя точки».
  label: string
  value: string
  // Что сделать, если поле оставили пустым; без неё пустое значение снимает поле.
  required?: string | undefined
  // Имя элемента в шапке — крупно, свойство — текстом тела.
  size?: 'section' | 'body'
  // Поле открыли нажатием: курсор сразу в нём.
  focus?: boolean | undefined
  onCommit: (next: string) => void
  // Из поля ушли — записав или нет.
  onLeave?: (() => void) | undefined
}

// Поле на месте: нижняя линия видна всегда, режима правки нет. Enter и уход из поля пишут, Esc возвращает записанное,
// второй Esc выходит из поля. Пустое обязательное не пишется: рамка, значок и что сделать.
export function InlineField({
  label,
  value,
  required,
  size = 'body',
  focus = false,
  onCommit,
  onLeave,
}: InlineFieldProps) {
  const [draft, setDraft] = useState(value)
  const [shown, setShown] = useState(value)
  const [empty, setEmpty] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const noteId = useId()
  // Значение пришло извне — правку отменили, карту обновили: поле показывает его.
  if (value !== shown) {
    setShown(value)
    setDraft(value)
    setEmpty(false)
  }
  useEffect(() => {
    if (focus) box.current?.focus()
  }, [focus])

  const commit = () => {
    const next = draft.trim()
    if (next === value) return
    if (next === '' && required !== undefined) {
      setEmpty(true)
      return
    }
    setEmpty(false)
    onCommit(next)
  }

  const key = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      commit()
      return
    }
    if (event.key !== 'Escape') return
    // Esc полю: лестница Esc панели его не видит.
    event.preventDefault()
    if (draft !== value || empty) {
      setDraft(value)
      setEmpty(false)
    } else event.currentTarget.blur()
  }

  return (
    <div className="flex flex-col gap-1 min-w-0">
      <textarea
        ref={box}
        aria-label={label}
        aria-invalid={empty}
        aria-describedby={empty ? noteId : undefined}
        rows={1}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          commit()
          onLeave?.()
        }}
        onKeyDown={key}
        className={cn(
          'block w-full min-h-control px-1 py-1 resize-none field-sizing-content bg-transparent text-primary transition-colors [overflow-wrap:anywhere]',
          size === 'section' ? 'text-section' : 'text-body',
          empty
            ? 'border-2 border-emphasis rounded-control'
            : 'border border-transparent border-b-strong hover:border-b-strong-hover',
        )}
      />
      {empty && (
        <span id={noteId} className="flex items-start gap-1 text-caption text-primary">
          <Icon size="sm" className="mt-0.5">
            <circle cx="12" cy="12" r="9" />
            <path d="M15 9l-6 6M9 9l6 6" />
          </Icon>
          {required}
        </span>
      )}
    </div>
  )
}
