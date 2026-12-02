import type { ReactNode } from 'react'
import { t } from '@/shared/i18n'
import { Badge } from '@/shared/ui/badge'
import { half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'

// Сообщение у знака, правку которого кабинет не записал: что случилось и что сделать. Даёт страница.
export interface SignNotice {
  text: string
  // Правка не записана, но лежит на карте: у знака — отметка «Не записано».
  pending: boolean
  actions: ReactNode
}

// Сообщение стоит над знаком и едет вместе с картой; размер у него экранный. Знака на карте нет — нет и сообщения.
export function NoticeAtSign({
  notice,
  node,
  layout,
}: {
  notice: SignNotice
  node: string
  layout: MapLayout
}) {
  const place = layout.nodes.find((item) => item.node.id === node)
  if (!place) return null
  const side = half(place.node)
  return (
    <div
      className="xpm-notice"
      style={{ left: (place.x - side) * UNIT, top: (place.y - side) * UNIT }}
    >
      <div className="xpm-notice-card">
        <div
          role="alert"
          className="flex flex-col items-start gap-3 w-field p-3 rounded-sheet border border-strong bg-raised shadow-overlay"
        >
          <p className="m-0 text-body text-primary">{notice.text}</p>
          <div className="flex items-center gap-2">{notice.actions}</div>
        </div>
        {notice.pending && <Badge>{t('karta.karta-processa.pending-mark.badge')}</Badge>}
      </div>
    </div>
  )
}
