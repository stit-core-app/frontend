import { type ReactNode, useId } from 'react'
import { createPortal } from 'react-dom'
import { useSidePanelNode } from './slot'

interface SidePanelProps {
  label: string
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

// Панель справа ложится на край листа от шапки до низа окна, лист под ней не перестраивается. «Скрыть» прячет
// содержимое, но не размонтирует: та же кнопка на том же месте возвращает его с прокруткой и набранным.
export function SidePanel({ label, title, open, onOpenChange, children }: SidePanelProps) {
  const slot = useSidePanelNode()
  const bodyId = useId()
  if (!slot) return null

  const toggleLabel = open ? 'Скрыть панель' : `Показать панель: ${title}`
  return createPortal(
    <aside aria-label={label}>
      <div
        id={bodyId}
        hidden={!open}
        className="absolute inset-y-0 right-0 z-10 flex flex-col w-detail max-w-full border-l border-strong bg-surface"
      >
        <h2 className="flex-none m-0 pl-6 pr-16 pt-5 pb-3 text-section font-semibold">{title}</h2>
        <div className="flex-1 min-h-0 px-6 pb-6 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </div>
      <button
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className="absolute top-4 right-6 z-20 flex items-center justify-center size-control rounded-control bg-surface text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM15 4v16" />
          <path d={open ? 'M9 10l2 2l-2 2' : 'M10 10l-2 2l2 2'} />
        </svg>
      </button>
    </aside>,
    slot,
  )
}
