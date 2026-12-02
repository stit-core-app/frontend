interface SpinnerProps {
  // Слово статуса обязательно: кольцо без слова не говорит, что идёт.
  label: string
}

// При сокращённом движении кольцо стоит: слово статуса остаётся.
export function Spinner({ label }: SpinnerProps) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-caption text-secondary">
      <span
        aria-hidden="true"
        className="flex-none size-icon-sm rounded-full border-2 border-subtle border-t-icon motion-safe:animate-spin"
      />
      {label}
    </span>
  )
}
