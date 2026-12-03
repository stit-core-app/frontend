import { type ReactNode, useId, useState } from 'react'
import { cn } from '@/shared/lib'

interface AccordionProps {
  // Строка реестра текстов; число записей — в ней самой: «Линии: 2».
  title: string
  icon?: ReactNode
  // Раскрытием управляет потребитель: переход к разделу раскрывает его. Без open — раздел помнит его сам.
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  // «+» рядом с шевроном: открывает поле новой записи и раздел не раскрывает.
  add?: { label: string; onAdd: () => void }
  // Линия над разделом. Её нет у первого раздела, если над ним не стоит шапка.
  ruled?: boolean
  level?: 2 | 3 | 4
  id?: string
  children: ReactNode
}

// Раздел панели справа. Свёрнутое тело не в порядке Tab и не у чтеца: inert, а видимость гаснет в конце перехода.
// Раскрытое видно сразу, без перехода видимости: фокус в него ставят тем же действием, что его раскрыло.
export function Accordion({
  title,
  icon,
  open,
  defaultOpen = true,
  onOpenChange,
  add,
  ruled = true,
  level = 3,
  id,
  children,
}: AccordionProps) {
  const [own, setOwn] = useState(defaultOpen)
  const expanded = open ?? own
  const headId = useId()
  const bodyId = useId()
  const Heading = `h${level}` as const

  const toggle = () => {
    if (open === undefined) setOwn(!expanded)
    onOpenChange?.(!expanded)
  }

  return (
    <div id={id} className={cn('relative', ruled && 'border-t border-subtle')}>
      <Heading className="m-0">
        <button
          type="button"
          id={headId}
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={toggle}
          className="flex items-center gap-2 w-full min-h-row-nav py-2 pl-4 pr-2.5 border-0 bg-transparent text-left text-primary cursor-pointer hover:bg-row-hover active:bg-control-active active:transition-none focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]"
        >
          {icon && (
            <span className="flex flex-none justify-center w-icon-md text-icon-subtle">{icon}</span>
          )}
          <span className="flex-1 min-w-0 text-overline uppercase text-section-head">{title}</span>
          {add && <span className="flex-none w-control" />}
          <svg
            className={cn(
              'flex-none text-icon-subtle [transition:transform_var(--motion-transition-expand)] motion-reduce:transition-none',
              expanded && 'rotate-180',
            )}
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
            <path d="M6 9l6 6l6 -6" />
          </svg>
        </button>
      </Heading>
      {add && (
        <button
          type="button"
          aria-label={add.label}
          data-tip={add.label}
          onClick={add.onAdd}
          className="absolute top-1 right-[calc(var(--size-control-md)+var(--space-3xs))] flex items-center justify-center size-control rounded-control border-0 bg-transparent text-icon cursor-pointer hover:bg-control-hover active:bg-control-active active:transition-none"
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
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      )}
      <section
        id={bodyId}
        aria-labelledby={headId}
        inert={!expanded}
        className={cn(
          'grid motion-reduce:transition-none',
          expanded
            ? 'grid-rows-[1fr] [transition:grid-template-rows_var(--motion-transition-expand)]'
            : 'grid-rows-[0fr] invisible [transition:grid-template-rows_var(--motion-transition-expand),visibility_var(--motion-transition-expand)]',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-1 pt-1 px-4 pb-4">{children}</div>
        </div>
      </section>
    </div>
  )
}
