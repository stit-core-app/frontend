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
  // Образцы — первые каналы карты: канал точки и сосед временной плашки.
  channels?: readonly LegendChannel[] | undefined
}

type Side = '' | 'in' | 'out' | 'both'

// Значки «Вход», «Выход» и обоих — у горящей плашки вместо значка канала, как на полотне.
const SIDE: Record<Exclude<Side, ''>, string> = {
  in: 'M14 12l-10 0M14 12l-4 4M14 12l-4 -4M20 4l0 16',
  out: 'M20 12l-10 0M20 12l-4 4M20 12l-4 -4M4 4l0 16',
  both: 'M2 12h6M5 9l3 3l-3 3M10 5v14M14 5v14M14 12h7M18 9l3 3l-3 3',
}

interface ChannelRow {
  label: TextKey
  lit: boolean
  plates: readonly (LegendChannel & { side: Side })[]
}

// Строки группы «Каналы»: плашка в покое, горящие с «Вход», «Выход» и обоими, временная — плашка строки и горящая в
// конце.
function channelRows(point: LegendChannel, other: LegendChannel): ChannelRow[] {
  return [
    {
      label: 'karta.karta-processa.legend-channel.label',
      lit: false,
      plates: [{ ...point, side: '' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-in.label',
      lit: true,
      plates: [{ ...point, side: 'in' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-out.label',
      lit: true,
      plates: [{ ...point, side: 'out' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-both.label',
      lit: true,
      plates: [{ ...point, side: 'both' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-tmp.label',
      lit: true,
      plates: [
        { ...other, side: '' },
        { ...point, side: 'out' },
      ],
    },
  ]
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
export function MapLegend({ legend = [], channels = [] }: MapLegendProps) {
  const keysId = useId()
  const own = keyed(legend, ({ sign }) => sign)
  const [point, other = point] = channels
  const rows = point && other ? channelRows(point, other) : []
  return (
    <>
      {(rows.length > 0 || own.length > 0) && (
        <section
          aria-label={t('karta.karta-processa.legend.section-title')}
          className="flex flex-col mt-1 mx-4 mb-4 p-3 rounded-sheet bg-(--map-paper) text-(--map-ink) text-body [&>dl+dl]:mt-2 [&>dl+dl]:pt-2 [&>dl+dl]:border-t [&>dl+dl]:border-subtle"
        >
          {rows.length > 0 && (
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-2 gap-y-1 items-center m-0">
              {rows.map(({ label, lit, plates }) => {
                const tip = t(
                  lit
                    ? 'karta.karta-processa.legend-channel-lit.tooltip'
                    : 'karta.karta-processa.legend-channel.tooltip',
                )
                return (
                  <Fragment key={label}>
                    <dt title={tip} className="xpm-legend-chips m-0">
                      {plates.map(({ word, icon, side }) => (
                        <span key={side} className="xpm-legend-chip" data-side={side || undefined}>
                          <svg
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className="xpm-legend-chip-icon"
                          >
                            <path d={side ? SIDE[side] : icon} />
                          </svg>
                          {word}
                        </span>
                      ))}
                    </dt>
                    <dd title={tip} className="m-0">
                      {t(label)}
                    </dd>
                  </Fragment>
                )
              })}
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
