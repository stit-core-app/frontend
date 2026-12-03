import { type KeyboardEvent, useRef } from 'react'
import { cn } from '@/shared/lib'

export interface TabItem<T extends string> {
  id: T
  title: string
}

interface TabsProps<T extends string> {
  // Ряд вкладок называет заголовок экрана: id заголовка.
  labelledBy: string
  items: TabItem<T>[]
  selected: T
  onSelect: (id: T) => void
  // id панели, которую переключают вкладки: панель называет выбранная вкладка (tabId).
  panel: string
}

export const tabId = (panel: string, id: string) => `${panel}-${id}`

// Вкладки по образцу ARIA: в порядке Tab — только выбранная, стрелки и Home/End выбирают соседнюю сразу; с края стрелка
// ведёт по кругу. Выбранная — полужирная, с полосой 2 px снизу; движения нет.
export function Tabs<T extends string>({
  labelledBy,
  items,
  selected,
  onSelect,
  panel,
}: TabsProps<T>) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  function move(event: KeyboardEvent, index: number) {
    const last = items.length - 1
    const to: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }
    const item = items[to[event.key] ?? -1]
    if (!item) return
    event.preventDefault()
    onSelect(item.id)
    buttons.current.get(item.id)?.focus()
  }

  return (
    <div role="tablist" aria-labelledby={labelledBy} className="flex gap-6 border-b border-subtle">
      {items.map((item, index) => {
        const active = item.id === selected
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) buttons.current.set(item.id, node)
              else buttons.current.delete(item.id)
            }}
            type="button"
            role="tab"
            id={tabId(panel, item.id)}
            aria-selected={active}
            aria-controls={panel}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(item.id)}
            onKeyDown={(event) => move(event, index)}
            className={cn(
              'h-row-tab -mb-px px-0 border-0 border-b-2 border-solid bg-transparent cursor-pointer transition-colors',
              active
                ? 'border-emphasis text-body-strong text-primary'
                : 'border-transparent text-body text-secondary hover:text-primary',
            )}
          >
            {item.title}
          </button>
        )
      })}
    </div>
  )
}
