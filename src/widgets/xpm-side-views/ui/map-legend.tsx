import { Fragment, useId } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { CANVAS_KEYS, type CanvasKey, keysOf } from '../lib/keys'
import './map-legend.css'

// Образец плашки канала: слово и путь значка 24 × 24 — как у плашки под именем точки.
export interface LegendChannel {
  word: string
  icon: string
}

interface MapLegendProps {
  legend: XpmMap['legend']
  channel?: LegendChannel | undefined
}

const KEY: Record<CanvasKey, { label: TextKey; caption: TextKey }> = {
  arrows: {
    label: 'karta.karta-processa.legend-key-arrows.label',
    caption: 'karta.karta-processa.legend-key-arrows.caption',
  },
  enter: {
    label: 'karta.karta-processa.legend-key-enter.label',
    caption: 'karta.karta-processa.legend-key-enter.caption',
  },
  esc: {
    label: 'karta.karta-processa.legend-key-esc.label',
    caption: 'karta.karta-processa.legend-key-esc.caption',
  },
  zoom: {
    label: 'karta.karta-processa.legend-key-zoom.label',
    caption: 'karta.karta-processa.legend-key-zoom.caption',
  },
  island: {
    label: 'karta.karta-processa.legend-key-island.label',
    caption: 'karta.karta-processa.legend-key-island.caption',
  },
}

// Легенда в панели справа: лист цвета карты с группами знаков, под ним — клавиши холста. Строки не нажимаются, у строки
// легенды — подсказка, как у знака на карте.
export function MapLegend({ legend = [], channel }: MapLegendProps) {
  const keysId = useId()
  const own = keyed(legend, ({ sign }) => sign)
  const channelTip = t('karta.karta-processa.legend-channel.tooltip')
  return (
    <>
      {(channel || own.length > 0) && (
        <section
          aria-label={t('karta.karta-processa.legend.section-title')}
          className="flex flex-col mt-1 mx-4 mb-4 p-3 rounded-sheet bg-(--map-paper) text-(--map-ink) text-body [&>dl+dl]:mt-2 [&>dl+dl]:pt-2 [&>dl+dl]:border-t [&>dl+dl]:border-subtle"
        >
          {channel && (
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-2 gap-y-1 items-center m-0">
              <dt title={channelTip} className="xpm-legend-chips m-0">
                <span className="xpm-legend-chip">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="xpm-legend-chip-icon">
                    <path d={channel.icon} />
                  </svg>
                  {channel.word}
                </span>
              </dt>
              <dd title={channelTip} className="m-0">
                {t('karta.karta-processa.legend-channel.label')}
              </dd>
            </dl>
          )}
          {own.length > 0 && (
            <dl className="grid grid-cols-[calc(var(--size-control-sm)+var(--space-2xs)+var(--space-3xs))_minmax(0,1fr)] gap-x-2 gap-y-1 items-center m-0">
              {own.map(({ key, item }) => {
                const tip = t('karta.karta-processa.sign-custom.tooltip', {
                  meaning: item.meaning,
                })
                return (
                  <Fragment key={key}>
                    <dt
                      title={tip}
                      className="m-0 text-center [font-weight:var(--map-weight-stage)]"
                    >
                      {item.sign}
                    </dt>
                    <dd title={tip} className="m-0">
                      {item.meaning}
                    </dd>
                  </Fragment>
                )
              })}
            </dl>
          )}
        </section>
      )}
      <section aria-labelledby={keysId} className="flex flex-col gap-2 mx-4 mb-4">
        <h3 id={keysId} className="m-0 text-overline uppercase text-section-head">
          {t('karta.karta-processa.legend-keys.section-title')}
        </h3>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-2 items-baseline m-0 text-body text-primary">
          {CANVAS_KEYS.map((key) => (
            <Fragment key={key}>
              <dt className="flex flex-wrap gap-1 m-0">
                {keysOf(t(KEY[key].label)).map((name) => (
                  <kbd
                    key={name}
                    className="px-1.5 border border-subtle rounded-tag bg-control-hover text-caption leading-[calc(1lh-2*var(--border-width-default))] text-primary [font-family:inherit] whitespace-nowrap"
                  >
                    {name}
                  </kbd>
                ))}
              </dt>
              <dd className="m-0">{t(KEY[key].caption)}</dd>
            </Fragment>
          ))}
        </dl>
      </section>
    </>
  )
}
