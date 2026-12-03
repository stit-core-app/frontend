import type { ReactNode } from 'react'
import { cn } from '@/shared/lib'

// Карточки делят ширину листа: в ряд — все, если каждой хватает 360; три (две) в ряд и на узком листе, но не у́же
// 216. Лишний 1 px — запас на округление долей: без него последняя карточка ушла бы в следующий ряд.
export function cardColumns(count: number): string {
  const share = `calc((100% - ${count - 1} * var(--space-lg) - 1px) / ${count})`
  const three = 'min(var(--size-card-min), calc((100% - 2 * var(--space-lg) - 1px) / 3))'
  return `repeat(auto-fill, minmax(min(100%, max(216px, ${three}, ${share})), 1fr))`
}

interface CardGridProps {
  // Сколько карточек делят ширину; при поиске — все, а не найденные: карточки не меняют размер.
  count: number
  // Поля сетки на листе; без них — без полей.
  className?: string | undefined
  children: ReactNode
}

// Сетка карточек — карт проекта и плиток проектов: одна формула ширины на обоих экранах.
export function CardGrid({ count, className, children }: CardGridProps) {
  return (
    <ul
      className={cn('grid gap-6 p-0 list-none', className ?? 'm-0')}
      style={{ gridTemplateColumns: cardColumns(count) }}
    >
      {children}
    </ul>
  )
}
