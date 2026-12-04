import { Fragment, type ReactNode, useId } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { CANVAS_KEYS, type CanvasKey, keysOf } from '../lib/keys'
import type { AreaSign, LineSign, MapSigns, NodeSign } from '../lib/signs'
import './map-legend.css'

// Образец плашки канала: слово и путь значка 24 × 24 — как у плашки под именем точки.
export interface LegendChannel {
  word: string
  icon: string
}

interface MapLegendProps {
  legend: XpmMap['legend']
  // Стандартные знаки этой карты — те, что на ней есть.
  signs?: MapSigns | undefined
  // Образцы — первые каналы карты: канал точки и сосед временной плашки.
  channels?: readonly LegendChannel[] | undefined
}

export type Sign = NodeSign | LineSign | AreaSign

const ARROW = 'M1.4 0L0.9 -0.3V0.3Z'
const DIAMOND = (r: number) => `M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`

// Подпись и подсказка строки — та же подсказка, что у знака на карте; образец — в долях d, d = 10 px.
const SIGNS: Record<Sign, { label: TextKey; tip: TextKey; sample: ReactNode }> = {
  'sign-point': {
    label: 'karta.karta-processa.sign-point.label',
    tip: 'karta.karta-processa.sign-point.tooltip',
    sample: <circle className="xpm-legend-solid" r={0.5} />,
  },
  'sign-point-outside': {
    label: 'karta.karta-processa.sign-point-outside.label',
    tip: 'karta.karta-processa.sign-point-outside.tooltip',
    sample: <circle className="xpm-legend-hollow" r={0.44} />,
  },
  'sign-point-optional': {
    label: 'karta.karta-processa.sign-point-optional.label',
    tip: 'karta.karta-processa.sign-point-optional.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-1.4 0.2C-1.1 -0.9 1.1 -0.9 1.4 0.2" />
        <circle className="xpm-legend-solid" r={0.5} />
      </>
    ),
  },
  'sign-point-joint': {
    label: 'karta.karta-processa.sign-point-joint.label',
    tip: 'karta.karta-processa.sign-point-joint.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-0.7 -0.75H0.7" />
        <circle className="xpm-legend-solid" cy={0.15} r={0.5} />
      </>
    ),
  },
  'sign-wip': {
    label: 'karta.karta-processa.sign-wip.label',
    tip: 'karta.karta-processa.sign-wip.tooltip',
    sample: (
      <>
        <circle className="xpm-legend-solid" r={0.5} />
        <circle className="xpm-legend-ring" r={0.75} />
      </>
    ),
  },
  'sign-trigger': {
    label: 'karta.karta-processa.sign-trigger.label',
    tip: 'karta.karta-processa.sign-trigger.tooltip',
    sample: <path className="xpm-legend-hollow" d={DIAMOND(0.5)} />,
  },
  'sign-trigger-table': {
    label: 'karta.karta-processa.sign-trigger-table.label',
    tip: 'karta.karta-processa.sign-trigger-table.tooltip',
    sample: (
      <>
        <path className="xpm-legend-hollow" d={DIAMOND(0.5)} />
        <path
          className="xpm-legend-line"
          d="M0.8 -0.45H1.5M0.8 0H1.5M0.8 0.45H1.5M1.15 -0.45V0.45"
        />
      </>
    ),
  },
  'sign-event': {
    label: 'karta.karta-processa.sign-event.label',
    tip: 'karta.karta-processa.sign-event.tooltip',
    sample: <path className="xpm-legend-hollow" d={DIAMOND(0.6)} />,
  },
  'sign-edge-start': {
    label: 'karta.karta-processa.sign-edge-start.label',
    tip: 'karta.karta-processa.sign-edge-start.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-1.3 -0.6V0.6M-1.3 0H-0.5" />
        <circle className="xpm-legend-solid" r={0.5} />
      </>
    ),
  },
  'sign-edge-continue': {
    label: 'karta.karta-processa.sign-edge-continue.label',
    tip: 'karta.karta-processa.sign-edge-continue.tooltip',
    sample: (
      <>
        <circle className="xpm-legend-solid" r={0.5} />
        <path className="xpm-legend-line" d="M0.5 0H1.3M1.3 -0.6V0.6" />
      </>
    ),
  },
  'line-flow-solid': {
    label: 'karta.karta-processa.line-flow-solid.label',
    tip: 'karta.karta-processa.line-flow-solid.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-1.4 0H1" />
        <path className="xpm-legend-arrow" d={ARROW} />
      </>
    ),
  },
  'line-flow-dashed': {
    label: 'karta.karta-processa.line-flow-dashed.label',
    tip: 'karta.karta-processa.line-flow-dashed.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line xpm-legend-dash" d="M-1.4 0H1" />
        <path className="xpm-legend-arrow" d={ARROW} />
      </>
    ),
  },
  'line-handover': {
    label: 'karta.karta-processa.line-handover.label',
    tip: 'karta.karta-processa.line-handover.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-1.4 -0.5H-0.2V0.5H1" />
        <path className="xpm-legend-arrow" d="M1.4 0.5L0.9 0.2V0.8Z" />
      </>
    ),
  },
  'line-back': {
    label: 'karta.karta-processa.line-back.label',
    tip: 'karta.karta-processa.line-back.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M1.4 0H-1" />
        <path className="xpm-legend-arrow" d="M-1.4 0L-0.9 -0.3V0.3Z" />
      </>
    ),
  },
  'line-parallel': {
    label: 'karta.karta-processa.line-parallel.label',
    tip: 'karta.karta-processa.line-parallel.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line" d="M-1.4 0L-0.8 -0.45H1M-1.4 0L-0.8 0.45H1" />
        <path
          className="xpm-legend-arrow"
          d="M1.4 -0.45L0.9 -0.75V-0.15ZM1.4 0.45L0.9 0.15V0.75Z"
        />
      </>
    ),
  },
  'line-interaction-sync': {
    label: 'karta.karta-processa.line-interaction-sync.label',
    tip: 'karta.karta-processa.line-interaction-sync.tooltip',
    sample: <path className="xpm-legend-line xpm-legend-dots" d="M-1.4 0H1.4" />,
  },
  'line-interaction-directed': {
    label: 'karta.karta-processa.line-interaction-directed.label',
    tip: 'karta.karta-processa.line-interaction-directed.tooltip',
    sample: (
      <>
        <path className="xpm-legend-line xpm-legend-dots" d="M-1.4 0H1" />
        <path className="xpm-legend-arrow" d={ARROW} />
      </>
    ),
  },
  'line-interaction-delay': {
    label: 'karta.karta-processa.line-interaction-delay.label',
    tip: 'karta.karta-processa.line-interaction-delay.tooltip',
    sample: <path className="xpm-legend-line xpm-legend-dots" d="M-1.4 0.5L1.4 -0.5" />,
  },
  'area-grey-zone': {
    label: 'karta.karta-processa.area-grey-zone.label',
    tip: 'karta.karta-processa.area-grey-zone.tooltip',
    sample: <rect className="xpm-legend-zone" x={-1.4} y={-0.6} width={2.8} height={1.2} />,
  },
  'area-blank': {
    label: 'karta.karta-processa.area-blank.label',
    tip: 'karta.karta-processa.area-blank.tooltip',
    sample: <rect className="xpm-legend-blank" x={-1.4} y={-0.6} width={2.8} height={1.2} />,
  },
  'area-corridor': {
    label: 'karta.karta-processa.area-corridor.label',
    tip: 'karta.karta-processa.area-corridor.tooltip',
    sample: <rect className="xpm-legend-corridor" x={-1.4} y={-0.6} width={2.8} height={1.2} />,
  },
}

// Образец знака — тот же, что в строке легенды: им отмечены и строки поиска по карте.
export function SignSample({ sign }: { sign: Sign }) {
  return (
    <svg viewBox="-1.5 -0.8 3 1.6" aria-hidden="true" className="xpm-legend-sign">
      {SIGNS[sign].sample}
    </svg>
  )
}

// Смысл знака словами — тот же в легенде панели и на листе.
export const signLabel = (sign: Sign) => t(SIGNS[sign].label)

// Группа — подсетка листа легенды: колонка образцов одна на все группы, смысл у всех групп — с одной вертикали.
const GROUP = 'col-span-full grid grid-cols-subgrid gap-y-1 items-center m-0'

// Группа стандартных знаков: строка — образец и смысл, подсказка — та же, что у знака на карте.
function SignRows({ signs }: { signs: readonly Sign[] }) {
  return (
    <dl className={GROUP}>
      {signs.map((sign) => {
        const { label, tip } = SIGNS[sign]
        return (
          <div key={sign} className="contents">
            <dt data-tip={t(tip)} className="m-0">
              <SignSample sign={sign} />
            </dt>
            <dd data-tip={t(tip)} className="m-0">
              {t(label)}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

type Side = '' | 'in' | 'out' | 'both'

// Значки «Вход», «Выход» и обоих — у горящей плашки вместо значка канала, как на полотне.
const SIDE: Record<Exclude<Side, ''>, string> = {
  in: 'M14 12l-10 0M14 12l-4 4M14 12l-4 -4M20 4l0 16',
  out: 'M20 12l-10 0M20 12l-4 4M20 12l-4 -4M4 4l0 16',
  both: 'M2 12h6M5 9l3 3l-3 3M10 5v14M14 5v14M14 12h7M18 9l3 3l-3 3',
}

type Plate = LegendChannel & { side: Side; quiet?: boolean }

export interface ChannelRow {
  label: TextKey
  tip: TextKey
  plates: readonly Plate[]
}

// Образец строки канала: плашки в ряд — значок и слово в одной рамке, на одной строке.
export function ChannelPlates({ plates }: { plates: readonly Plate[] }) {
  return plates.map(({ word, icon, side, quiet }) => (
    <span
      key={`${side}-${quiet ? 'q' : 'l'}`}
      className="xpm-legend-chip"
      data-side={side || undefined}
      data-quiet={quiet ? '' : undefined}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="xpm-legend-chip-icon">
        <path d={side ? SIDE[side] : icon} />
      </svg>
      {word}
    </span>
  ))
}

const LIT_TIP: TextKey = 'karta.karta-processa.legend-channel-lit.tooltip'

// Строки группы «Каналы»: плашка в покое, тихий знак входа или выхода без подробностей, горящие с «Вход», «Выход» и
// обоими, временная — плашка строки и горящая в конце.
export function channelRows(point: LegendChannel, other: LegendChannel): ChannelRow[] {
  return [
    {
      label: 'karta.karta-processa.legend-channel.label',
      tip: 'karta.karta-processa.legend-channel.tooltip',
      plates: [{ ...point, side: '' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-dir.label',
      tip: 'karta.karta-processa.legend-channel-dir.tooltip',
      plates: [
        { ...point, side: 'in', quiet: true },
        { ...point, side: 'out', quiet: true },
      ],
    },
    {
      label: 'karta.karta-processa.legend-channel-in.label',
      tip: LIT_TIP,
      plates: [{ ...point, side: 'in' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-out.label',
      tip: LIT_TIP,
      plates: [{ ...point, side: 'out' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-both.label',
      tip: LIT_TIP,
      plates: [{ ...point, side: 'both' }],
    },
    {
      label: 'karta.karta-processa.legend-channel-tmp.label',
      tip: LIT_TIP,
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

// Легенда в панели справа: лист цвета карты с группами знаков без заголовков — узлы, каналы, линии, зоны и свои знаки,
// — под ним клавиши холста. Строки не нажимаются, у строки легенды — подсказка, как у знака на карте.
export function MapLegend({ legend = [], signs, channels = [] }: MapLegendProps) {
  const keysId = useId()
  const own = keyed(legend, ({ sign }) => sign)
  const [point, other = point] = channels
  const rows = point && other ? channelRows(point, other) : []
  const { nodes = [], lines = [], areas = [] } = signs ?? {}
  const any = nodes.length + rows.length + lines.length + areas.length + own.length > 0
  return (
    <>
      {any && (
        <section
          aria-label={t('karta.karta-processa.legend.section-title')}
          className="grid grid-cols-[minmax(30px,max-content)_minmax(0,1fr)] gap-x-2 mt-1 mx-4 mb-4 p-3 rounded-sheet bg-(--map-paper) text-(--map-ink) text-body [&>dl+dl]:mt-2 [&>dl+dl]:pt-2 [&>dl+dl]:border-t [&>dl+dl]:border-subtle"
        >
          {nodes.length > 0 && <SignRows signs={nodes} />}
          {rows.length > 0 && (
            <dl className={GROUP}>
              {rows.map(({ label, tip, plates }) => {
                const hint = t(tip)
                // Строка с двумя плашками колонку образцов не расширяет: её плашки и смысл идут в строку во всю ширину.
                return (
                  <div
                    key={label}
                    className={
                      plates.length > 1 ? 'col-span-full flex items-center gap-x-2' : 'contents'
                    }
                  >
                    <dt
                      data-tip={hint}
                      className={
                        plates.length > 1
                          ? 'xpm-legend-chips flex-none m-0'
                          : 'xpm-legend-chips m-0'
                      }
                    >
                      <ChannelPlates plates={plates} />
                    </dt>
                    <dd data-tip={hint} className="m-0 min-w-0">
                      {t(label)}
                    </dd>
                  </div>
                )
              })}
            </dl>
          )}
          {lines.length > 0 && <SignRows signs={lines} />}
          {areas.length > 0 && <SignRows signs={areas} />}
          {own.length > 0 && (
            <dl className={GROUP}>
              {own.map(({ key, item }) => {
                const tip = t('karta.karta-processa.sign-custom.tooltip', {
                  meaning: item.meaning,
                })
                return (
                  <div key={key} className="contents">
                    <dt data-tip={tip} className="m-0 [font-weight:var(--map-weight-stage)]">
                      {item.sign}
                    </dt>
                    <dd data-tip={tip} className="m-0">
                      {item.meaning}
                    </dd>
                  </div>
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
