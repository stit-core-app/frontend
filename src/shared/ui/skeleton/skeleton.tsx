import { cn } from '@/shared/lib'
import { Spinner } from '@/shared/ui/spinner'

const LINES = ['first', 'second', 'third', 'fourth', 'fifth'] as const

interface SkeletonProps {
  // Слово статуса — «Карты открываются»: плашки стоят, движется только кольцо рядом со словом.
  label: string
  // Столько строк, сколько будет содержимого, но не больше пяти: заготовка другой высоты сдвинет экран.
  lines?: 1 | 2 | 3 | 4 | 5
  title?: boolean
}

export function Skeleton({ label, lines = 3, title = false }: SkeletonProps) {
  return (
    <div className="flex flex-col gap-4">
      <div aria-hidden="true" className="flex flex-col gap-2">
        {title && <span className="h-6 w-2/5 rounded-tag bg-row-hover" />}
        {LINES.slice(0, lines).map((line, at) => (
          <span
            key={line}
            className={cn('h-3 rounded-tag bg-row-hover', at === lines - 1 && 'w-3/5')}
          />
        ))}
      </div>
      <Spinner label={label} />
    </div>
  )
}
