import type { ReactNode } from 'react'
import { cn, keyed } from '@/shared/lib'

export interface Description {
  label: string
  value: ReactNode
}

interface DescriptionListProps {
  items: readonly Description[]
  // Рядом — подпись и значение колонками 1 : 2, для коротких значений; auto — рядом, пока контейнер не уже 346 px.
  layout?: 'column' | 'row' | 'auto'
}

// Пары «подпись — значение»: группы разводит воздух, подпись отделяет цвет. Пары без значения нет.
export function DescriptionList({ items, layout = 'column' }: DescriptionListProps) {
  const pairs = keyed(
    items.filter(({ value }) => value !== null && value !== undefined && value !== ''),
    ({ label }) => label,
  )
  if (pairs.length === 0) return null
  return (
    <dl className="flex flex-col gap-3 m-0">
      {pairs.map(({ key, item }) => (
        <div
          key={key}
          className={cn(
            'min-w-0',
            layout === 'column'
              ? 'flex flex-col gap-1'
              : 'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 items-baseline',
            layout === 'auto' && '@max-[346px]:flex @max-[346px]:flex-col @max-[346px]:gap-1',
          )}
        >
          <dt className="m-0 text-caption text-secondary">{item.label}</dt>
          <dd className="m-0 max-w-text-max text-body text-primary [overflow-wrap:anywhere]">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
