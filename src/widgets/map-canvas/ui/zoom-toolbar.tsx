import type { ReactNode } from 'react'
import { ZOOM_MAX, ZOOM_MIN, zoomPercent } from '../lib/zoom'

interface ZoomToolbarProps {
  zoom: number
  onStep: (direction: 1 | -1) => void
  onWhole: () => void
}

// Панель вида. У предела кнопка остаётся на месте и в фокусе, а подсказка говорит, почему не сработает.
export function ZoomToolbar({ zoom, onStep, onWhole }: ZoomToolbarProps) {
  const percent = zoomPercent(zoom)
  return (
    <fieldset className="xpm-toolbar" aria-label="Движение по карте">
      <Tool
        name="Отдалить"
        limit={zoom <= ZOOM_MIN ? `Это самый мелкий масштаб — ${percent} %` : ''}
        onClick={() => onStep(-1)}
      >
        <path d="M5 12h14" />
      </Tool>
      <output className="xpm-scale">{percent} %</output>
      <Tool
        name="Приблизить"
        limit={zoom >= ZOOM_MAX ? `Это самый крупный масштаб — ${percent} %` : ''}
        onClick={() => onStep(1)}
      >
        <path d="M12 5v14M5 12h14" />
      </Tool>
      <Tool name="Вся карта" onClick={onWhole}>
        <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
        <path d="M4 16v2a2 2 0 0 0 2 2h2" />
        <path d="M16 4h2a2 2 0 0 1 2 2v2" />
        <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
      </Tool>
    </fieldset>
  )
}

function Tool({
  name,
  limit = '',
  onClick,
  children,
}: {
  name: string
  limit?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="xpm-tool"
      aria-label={name}
      aria-disabled={limit !== ''}
      title={limit || name}
      onClick={limit ? undefined : onClick}
    >
      <svg className="xpm-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}
