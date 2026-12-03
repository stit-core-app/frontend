import { t } from '@/shared/i18n'
import { useMenu } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { Menu, menuRow } from '@/shared/ui/menu'

interface ElementMenuProps {
  // Чьё это меню: имя элемента — имя листа для чтеца.
  name: string
  onRemove: () => void
}

// «Ещё» в шапке панели элемента: действия над элементом целиком.
export function ElementMenu({ name, onRemove }: ElementMenuProps) {
  const { open, boxRef, buttonRef, toggle, openOnArrow } = useMenu()
  const remove = () => {
    toggle()
    onRemove()
  }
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
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-row=""
          onClick={remove}
          className={menuRow}
        >
          {t('karta.pravka-karty.sign-remove.action')}
        </button>
      </Menu>
    </div>
  )
}
