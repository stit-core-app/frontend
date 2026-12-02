import { createLink } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib'

// Ссылка всегда подчёркнута: цветом от текста она не отличается. Наведение и нажатие — светлее и толще линия.
export const linkClass =
  'text-link underline decoration-[length:var(--border-width-default)] underline-offset-[var(--space-3xs)] rounded-tag cursor-pointer transition-colors hover:text-link-hover hover:decoration-[length:var(--border-width-strong)] active:text-link-hover active:decoration-[length:var(--border-width-strong)] active:bg-control-hover'

function Anchor({ className, ...props }: ComponentProps<'a'>) {
  return <a {...props} className={cn(linkClass, className)} />
}

// Переход по адресу кабинета с видом ссылки ДС: типы адресов и параметров — от роутера.
export const TextLink = createLink(Anchor)
