import type { ReactNode } from 'react'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'

interface BannerProps {
  // Пути значка 24 × 24 со штрихом 2: статус — словом и значком, без цвета.
  icon: ReactNode
  // Что с картой и что из этого следует.
  children: ReactNode
  // Одно действие — «Повторить».
  action?: { label: string; run: () => void } | undefined
}

// Сообщение о карте целиком — вверху окна полотна во всю его ширину; карта под ним сдвигается вниз. Объявляется
// вежливо: на встрече не перебивает.
export function Banner({ icon, children, action }: BannerProps) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-start gap-3 w-full py-3 px-6 border-b border-subtle bg-surface text-body text-primary"
    >
      <Icon size="sm" className="mt-0.5 text-icon">
        {icon}
      </Icon>
      <p className="flex-1 min-w-0 max-w-content-max m-0">{children}</p>
      {action && (
        <span className="flex-none -my-1">
          <Button variant="tertiary" onClick={action.run}>
            {action.label}
          </Button>
        </span>
      )}
    </div>
  )
}
