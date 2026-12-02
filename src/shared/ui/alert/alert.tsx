import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'

export type AlertTone = 'error' | 'warning' | 'info'

// Тяжесть различают иконка и слово, а не цвет: ошибка — круг с крестом, предупреждение — треугольник, «к сведению» —
// круг с «i».
const ICON: Record<AlertTone, ReactNode> = {
  error: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9l-6 6M9 9l6 6" />
    </>
  ),
  warning: (
    <path d="M12 9v4M10.4 3.9L2.5 17.5a1.8 1.8 0 0 0 1.6 2.7h15.8a1.8 1.8 0 0 0 1.6-2.7L13.6 3.9a1.8 1.8 0 0 0-3.2 0zM12 16.5v.01" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01M11 12h1v4h1" />
    </>
  ),
}

interface AlertProps extends Omit<ComponentProps<'div'>, 'className' | 'title' | 'children'> {
  tone: AlertTone
  // Слово тяжести — первым, отдельной строкой.
  title: string
  // Что нарушено, чем грозит, как исправить — отдельными абзацами <p>.
  children: ReactNode
}

// Сообщение у своего места листа: находка проверки, ошибка операции, подсказка до действия; само не исчезает. У ошибки —
// единственная рамка, тушью; предупреждение и «к сведению» — тоном. Объявлять ли его чтецу, решает тот, кто рисует:
// role="alert" или "status".
export function Alert({ tone, title, children, ...props }: AlertProps) {
  return (
    <div
      {...props}
      className={cn(
        'flex items-start gap-3 w-full p-4 rounded-control text-body text-primary',
        tone === 'error'
          ? 'border-2 border-emphasis bg-surface'
          : 'border border-transparent bg-raised',
      )}
    >
      <Icon size="sm" className="mt-0.5 text-icon">
        {ICON[tone]}
      </Icon>
      <div className="flex flex-col gap-1 min-w-0 [&_p]:m-0 [&_p+p]:mt-2">
        <span className="text-body-strong">{title}</span>
        {children}
      </div>
    </div>
  )
}
