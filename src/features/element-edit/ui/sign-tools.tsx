import type { MapElement, XpmNode } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { usePickNode } from '../model/pick'
import { useRemoveNode } from '../model/remove'
import { ElementMenu } from './element-menu'

interface SignToolsProps {
  element: Extract<MapElement, { node: XpmNode }>
  // «Ещё» раскрыто сразу: меню знака открыли правой кнопкой мыши или Shift+F10.
  menu: boolean
  // Узла на карте больше нет: выбор уходит с него.
  onLeave: () => void
}

// Кнопки у выбранного знака: «Удалить» и «Ещё» с меню знака. Карту только читают — кнопок нет.
export function SignTools({ element, menu, onLeave }: SignToolsProps) {
  const remove = useRemoveNode(element, onLeave, 'holst')
  const pick = usePickNode(element)
  if (!remove) return null
  const { node } = element
  return (
    <div
      role="toolbar"
      aria-label={t('karta.karta-processa.node.aria', { kind: node.type, name: node.name })}
      className="flex gap-0.5 p-1 rounded-control border border-strong bg-raised shadow-overlay"
    >
      <IconButton label={t('karta.pravka-karty.remove.tooltip')} onClick={() => void remove()}>
        <Icon>
          <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" />
        </Icon>
      </IconButton>
      <ElementMenu
        name={node.name}
        opened={menu}
        onConnect={pick?.connect}
        onMove={pick?.move}
        onRemove={() => void remove()}
      />
    </div>
  )
}
