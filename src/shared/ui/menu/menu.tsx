import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/shared/lib'
import { floating, type Placement } from '@/shared/ui/popover'

// Пункт меню оболочки — строка 36: наведение, нажатие, отмеченный и текущий — фоном, недоступный — без наведения;
// фокус — кольцом внутрь, чтобы не ложиться на соседние пункты.
export const menuRow =
  'flex flex-none items-center gap-2 h-row-menu px-2 rounded-control text-body text-primary no-underline whitespace-nowrap cursor-pointer hover:bg-row-hover active:bg-control-active aria-checked:bg-selected aria-[current=page]:bg-selected aria-disabled:cursor-default aria-disabled:hover:bg-transparent focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

interface MenuProps extends Omit<ComponentProps<'div'>, 'className' | 'children' | 'role'> {
  open: boolean
  placement: Placement
  // Команды — меню, переходы по ссылкам — навигация: строки и стрелки у них одни.
  role?: 'menu' | 'navigation' | undefined
  // Список с длинными именами — шириной поповера, но не шире панели.
  wide?: boolean
  children: ReactNode
}

export function Menu({
  open,
  placement,
  role = 'menu',
  wide = false,
  children,
  ...sheet
}: MenuProps) {
  return (
    <div
      {...sheet}
      role={role}
      aria-hidden={!open}
      inert={!open}
      className={cn(
        floating(open, placement),
        'gap-0.5 p-1',
        wide ? 'min-w-popover max-w-menu-max' : 'min-w-menu-min',
      )}
    >
      {children}
    </div>
  )
}

export function MenuGroupLabel({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div id={id} className="px-2 py-1 text-caption-strong text-secondary truncate">
      {children}
    </div>
  )
}

export function MenuSeparator() {
  return <span aria-hidden="true" className="flex-none h-px my-1 bg-divider" />
}
