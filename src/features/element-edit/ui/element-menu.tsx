import { t } from '@/shared/i18n'
import { useMenu } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { Menu, menuRow } from '@/shared/ui/menu'

interface ElementMenuProps {
  // Чьё это меню: имя элемента — имя листа для чтеца.
  name: string
  // «Соединить» и «Перенести» — у узла; у других элементов их нет.
  onConnect?: (() => void) | undefined
  onMove?: (() => void) | undefined
  onRemove: () => void
  // Меню открыто сразу: его открыли правой кнопкой мыши или Shift+F10 у знака.
  opened?: boolean | undefined
}

// «Ещё» в шапке панели элемента: действия над элементом целиком.
export function ElementMenu({ name, onConnect, onMove, onRemove, opened }: ElementMenuProps) {
  const { open, boxRef, buttonRef, toggle, openOnArrow } = useMenu(opened)
  const run = (action: () => void) => () => {
    toggle()
    action()
  }
  const item = (label: string, action: () => void) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-row=""
      onClick={run(action)}
      className={menuRow}
    >
      {label}
    </button>
  )
  return (
    <div ref={boxRef} className="relative flex-none">
      <IconButton
        ref={buttonRef}
        label={t('karta.pravka-karty.sign-menu.tooltip')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={openOnArrow}
      >
        <Icon>
          <path d="M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
        </Icon>
      </IconButton>
      <Menu open={open} placement="below-end" aria-label={name}>
        {onConnect && item(t('karta.pravka-karty.sign-connect.action'), onConnect)}
        {onMove && item(t('karta.pravka-karty.sign-move.action'), onMove)}
        {item(t('karta.pravka-karty.sign-remove.action'), onRemove)}
      </Menu>
    </div>
  )
}
