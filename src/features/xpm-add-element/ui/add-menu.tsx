import { useId } from 'react'
import { type TextKey, t } from '@/shared/i18n'
import { cn, useMenu } from '@/shared/lib'
import type { NewKind } from '../model/new-node'

const ITEMS: readonly (readonly [NewKind, TextKey])[] = [
  ['point', 'karta.pravka-karty.add-point.action'],
  ['trigger', 'karta.pravka-karty.add-trigger.action'],
  ['event', 'karta.pravka-karty.add-event.action'],
]

const SHEET =
  'absolute left-0 bottom-full z-10 flex flex-col gap-0.5 min-w-44 mb-3 p-1 rounded-sheet border border-strong bg-raised shadow-overlay'
const ROW =
  'flex flex-none items-center h-row-menu px-2 border-0 rounded-control bg-transparent text-body text-primary text-left whitespace-nowrap cursor-pointer hover:bg-row-hover active:bg-control-active'
// Кольцо фокуса — внутри кнопки, как у кнопок островка.
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'
const SOLID =
  'inline-flex flex-none items-center justify-center size-control p-0 border-0 rounded-control bg-accent text-on-accent cursor-pointer hover:bg-accent-hover active:bg-accent-active aria-expanded:bg-accent-active'

interface AddMenuProps {
  // id кнопки: на неё возвращается фокус, когда добавление отменили.
  buttonId: string
  // byKey — пункт выбрали с клавиатуры: место нового элемента тогда сразу ведут стрелки.
  onPick: (kind: NewKind, byKey: boolean) => void
}

// «Добавить» — кнопка группы правки на островке и меню видов элемента над ней. Кнопка ходит стрелками островка
// (data-tool), остановку Tab ей ставит островок.
export function AddMenu({ buttonId, onPick }: AddMenuProps) {
  const { open, boxRef, buttonRef, toggle, dismiss, openOnArrow } = useMenu()
  const id = useId()
  const label = t('karta.pravka-karty.add.action')
  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        data-tool=""
        tabIndex={-1}
        aria-label={label}
        data-tip={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
        onKeyDown={openOnArrow}
        className={cn(SOLID, INSIDE)}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} className={SHEET}>
          {ITEMS.map(([kind, key]) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-row=""
              onClick={(event) => {
                dismiss()
                onPick(kind, event.detail === 0)
              }}
              className={ROW}
            >
              {t(key)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
