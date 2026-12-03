import { useId } from 'react'
import type { ProjectSummary } from '@/entities/project'
import { t } from '@/shared/i18n'
import { cn, useMenu } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { Menu, menuRow } from '@/shared/ui/menu'
import type { ArchiveOp } from '../model/use-project-archive'

interface ProjectMenuProps {
  project: ProjectSummary
  onPick: (op: ArchiveOp) => void
}

// Меню проекта заказчика у правого края его строки: в работе — «Архивировать», в архиве — «Вернуть из архива».
export function ProjectMenu({ project, onPick }: ProjectMenuProps) {
  const { open, boxRef, buttonRef, toggle, dismiss, openOnArrow } = useMenu()
  const id = useId()
  const op: ArchiveOp = project.archived ? 'unarchive' : 'archive'
  return (
    <div ref={boxRef} className="relative flex-none">
      <IconButton
        ref={buttonRef}
        label={t('proekty.arkhiv-proekta.more.tooltip', { project: project.name })}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        onKeyDown={openOnArrow}
      >
        <Icon>
          <circle cx="5" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
        </Icon>
      </IconButton>
      <Menu id={id} open={open} placement="below">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-row=""
          onClick={() => {
            dismiss()
            onPick(op)
          }}
          className={cn(menuRow, 'text-left')}
        >
          {t(
            op === 'archive'
              ? 'proekty.arkhiv-proekta.archive.action'
              : 'proekty.arkhiv-proekta.unarchive.action',
          )}
        </button>
      </Menu>
    </div>
  )
}
