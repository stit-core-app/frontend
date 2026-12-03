import { type RefObject, useLayoutEffect, useRef } from 'react'
import { type XpmMap, zoneAt } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { type Box, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import { FIELD_X, FIELD_Y } from '../lib/zoom'
import { zoneBox } from '../model/zone-spot'
import { followZoom } from './follow-zoom'
import './zone-spot.css'

// Ярлык — над рамкой, вплотную.
export const SPOT_CAP = 24

export interface MapSpot {
  id: string
  box: Box
  label: string
}

// Место выбранной зоны: рамка и ярлык «Серая зона · 1 из 2». Зоны на карте нет — места нет.
export function zoneSpot(map: XpmMap, layout: MapLayout, id: string): MapSpot | null {
  const zone = zoneAt(map, `zone-${id}`)
  const box = zoneBox(layout, id)
  if (!zone || !box) return null
  return {
    id,
    box,
    label: t('karta.nakhodki-i-probely.spot-zone.caption', {
      kind: t('karta.element.kind.caption', { kind: zone.kind }),
      position: zone.position,
      count: zone.count,
    }),
  }
}

interface ZoneSpotLayerProps {
  spot: MapSpot
  zoom: number
  sheet: RefObject<HTMLElement | null>
  width: number
  height: number
  onClose: () => void
}

const scaled = (value: number, shift = 0) => `calc(${value}px * var(--band-z) + ${shift}px)`

// Рамка места у выбранной зоны и ярлык с «×» над ней.
export function ZoneSpotLayer({ spot, zoom, sheet, width, height, onClose }: ZoneSpotLayerProps) {
  const layer = useRef<HTMLDivElement>(null)
  const [x0, y0, x1, y1] = spot.box.map((value) => value * UNIT)

  useLayoutEffect(() => {
    const own = layer.current
    const paper = sheet.current
    if (!own || !paper) return
    return followZoom(paper, zoom, (value) => own.style.setProperty('--band-z', String(value)))
  }, [zoom, sheet])

  return (
    <div
      ref={layer}
      className="xpm-spot-layer"
      style={{ width: scaled(width, 2 * FIELD_X), height: scaled(height, 2 * FIELD_Y) }}
    >
      <div
        className="xpm-spot"
        style={{
          left: scaled(x0 ?? 0, FIELD_X),
          top: scaled(y0 ?? 0, FIELD_Y),
          width: scaled((x1 ?? 0) - (x0 ?? 0)),
          height: scaled((y1 ?? 0) - (y0 ?? 0)),
        }}
      />
      <div
        className="xpm-spot-cap"
        style={{ left: scaled(x0 ?? 0, FIELD_X), top: scaled(y0 ?? 0, FIELD_Y - SPOT_CAP) }}
      >
        <span>{spot.label}</span>
        <IconButton
          size="sm"
          label={t('karta.nakhodki-i-probely.spot-off.tooltip')}
          onClick={onClose}
        >
          <Icon>
            <path d="M18 6l-12 12M6 6l12 12" />
          </Icon>
        </IconButton>
      </div>
    </div>
  )
}
