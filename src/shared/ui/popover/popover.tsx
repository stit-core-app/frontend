import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/shared/lib'

export type Placement = 'below' | 'below-end' | 'right-end'

const PLACEMENT: Record<Placement, string> = {
  below: 'top-full left-0 mt-1',
  // Кнопка у правого края — лист под ней влево, в пределах окна.
  'below-end': 'top-full right-0 mt-1',
  'right-end': 'bottom-0 left-full ml-2',
}

// Всплывающий лист у своей кнопки: появляется прозрачностью и сдвигом за 150 мс, уходит за 100 мс; сдвиг — токен ДС,
// при сокращённом движении он нулевой. Видимость гаснет после ухода, а не сразу: иначе ухода не видно.
export function floating(open: boolean, placement: Placement): string {
  return cn(
    'absolute z-nav flex flex-col rounded-sheet border border-subtle bg-raised shadow-overlay',
    PLACEMENT[placement],
    open
      ? 'visible opacity-100 translate-y-0 [transition:opacity_var(--motion-transition-popupEnter),translate_var(--motion-transition-popupEnter)]'
      : 'invisible opacity-0 translate-y-[calc(var(--motionScale-translateSmall)*1px)] pointer-events-none [transition:opacity_var(--motion-transition-popupExit),translate_var(--motion-transition-popupExit),visibility_0s_var(--motion-duration-fast)]',
  )
}

interface PopoverProps extends Omit<ComponentProps<'div'>, 'className' | 'children'> {
  open: boolean
  placement: Placement
  children: ReactNode
}

// Закрытый лист остаётся в дереве ради ухода, но скрыт от чтеца и недоступен с клавиатуры.
export function Popover({ open, placement, children, ...sheet }: PopoverProps) {
  return (
    <div
      {...sheet}
      aria-hidden={!open}
      inert={!open}
      className={cn(floating(open, placement), 'w-popover max-w-full gap-1 p-4')}
    >
      {children}
    </div>
  )
}
