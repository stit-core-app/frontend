import { type Ref, useId } from 'react'

export interface RadioOption<T extends string> {
  value: T
  label: string
  // Подсказка варианта — по наведению и с клавиатуры, слоем подсказок кабинета.
  tip?: string
}

interface RadioGroupProps<T extends string> {
  legend: string
  options: readonly RadioOption<T>[]
  value: T | undefined
  onChange: (value: T) => void
  error?: string | undefined
  // Первый вариант: на него встаёт фокус, когда форма нашла ошибку группы.
  firstRef?: Ref<HTMLInputElement>
}

// Выбор одного из нескольких — родные переключатели в группе с подписью: стрелки ходят по вариантам, ошибка — под
// группой, тем же видом, что у поля, и в описании группы для чтеца.
export function RadioGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  error,
  firstRef,
}: RadioGroupProps<T>) {
  const name = useId()
  const errorId = `${name}-error`
  return (
    <fieldset
      aria-describedby={error === undefined ? undefined : errorId}
      className="flex flex-col gap-1 min-w-0 m-0 p-0 border-0"
    >
      <legend className="p-0 mb-1 text-caption text-secondary">{legend}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        {options.map((option, index) => (
          <label
            key={option.value}
            data-tip={option.tip}
            className="inline-flex items-center gap-2 min-h-control text-body text-primary cursor-pointer"
          >
            <input
              ref={index === 0 ? firstRef : undefined}
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              aria-invalid={error !== undefined || undefined}
              onChange={() => onChange(option.value)}
              className="flex-none size-4 m-0 accent-accent cursor-pointer"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error !== undefined && (
        <span id={errorId} className="flex items-start gap-1 text-caption text-primary">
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
      )}
    </fieldset>
  )
}
