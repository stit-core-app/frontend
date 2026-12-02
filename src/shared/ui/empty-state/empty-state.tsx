import type { ReactNode } from 'react'

interface EmptyStateProps {
  // Почему здесь пусто и что сделать — одной фразой из реестра текстов.
  children: ReactNode
  // Одно действие области, если оно у неё есть; у раздела панели его нет — форма раздела рядом.
  action?: ReactNode
}

export function EmptyState({ children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 px-6 text-center">
      <p className="m-0 max-w-text-max text-body text-secondary">{children}</p>
      {action !== undefined && <div className="mt-2">{action}</div>}
    </div>
  )
}
