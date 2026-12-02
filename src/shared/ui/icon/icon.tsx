import type { ReactNode } from 'react'
import { cn } from '@/shared/lib'

interface IconProps {
  size?: 'sm' | 'md'
  className?: string | undefined
  children: ReactNode
}

// Значки — контуром, как в макете: штрих 2 по сетке 24, цвет — от текста.
export function Icon({ size = 'md', className, children }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('flex-none', size === 'sm' ? 'size-icon-sm' : 'size-icon-md', className)}
    >
      {children}
    </svg>
  )
}

export function CheckIcon({ className }: { className?: string | undefined }) {
  return (
    <Icon size="sm" className={className}>
      <path d="M5 12l5 5l10 -10" />
    </Icon>
  )
}

export function ChevronIcon({ className }: { className?: string | undefined }) {
  return (
    <Icon size="sm" className={className}>
      <path d="M6 9l6 6l6 -6" />
    </Icon>
  )
}

export function SearchIcon({ className }: { className?: string | undefined }) {
  return (
    <Icon size="sm" className={className}>
      <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
      <path d="M21 21l-6 -6" />
    </Icon>
  )
}
