import { useState } from 'react'
import {
  type MapZone,
  nextZone,
  type XpmMap,
  type XpmNode,
  zoneLanes,
  zoneSpan,
} from '@/entities/xpm-map'
import { type MapEdit, useMapEdit } from '@/features/element-edit'
import { t } from '@/shared/i18n'
import { useEscape } from '@/shared/lib'
import { Button } from '@/shared/ui/button'
import { DescriptionList } from '@/shared/ui/description-list'
import { SidePanel } from '@/shared/ui/side-panel'
import { VIEWS } from '../config/views'
import { BackToList } from './back-to-list'
import { SignSample } from './map-legend'

// Что это за зона — тот же текст, что у её знака в легенде.
const WHAT = {
  zone: 'karta.karta-processa.area-grey-zone.tooltip',
  blank: 'karta.karta-processa.area-blank.tooltip',
} as const

const SAMPLE = { zone: 'area-grey-zone', blank: 'area-blank' } as const

const nameOf = (node: XpmNode | string) => (typeof node === 'string' ? node : node.name)

// Участок словами: «от «Запись» до «Приём»», у одного узла — «у точки «Запись»».
export function spanWords(zone: MapZone['zone'], map: XpmMap): string {
  const span = zoneSpan(zone, map)
  if (span.kind === 'span') {
    return t('karta.nakhodki-i-probely.zone-span.caption', {
      from: nameOf(span.from),
      to: nameOf(span.to),
    })
  }
  return t('karta.nakhodki-i-probely.zone-point.caption', {
    kind: typeof span.point === 'string' ? 'point' : span.point.type,
    point: nameOf(span.point),
  })
}

// Поле «Участок» серой зоны: от первой до последней точки, у одного узла — как в разборе.
function spanValue(zone: MapZone['zone'], map: XpmMap): string {
  const span = zoneSpan(zone, map)
  return span.kind === 'span'
    ? t('karta.pravka-karty.zone-span.caption', { from: nameOf(span.from), to: nameOf(span.to) })
    : spanWords(zone, map)
}

// Участок серой зоны правят на карте, которую можно править: «Изменить участок» включает выбор точек на карте.
function spanItems(zone: MapZone, map: XpmMap, edit: MapEdit | null) {
  if (zone.kind !== 'zone' || !edit?.editable || edit.held) return []
  return [
    {
      label: t('karta.pravka-karty.zone-span.label'),
      value: (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="[overflow-wrap:anywhere]">{spanValue(zone.zone, map)}</span>
          <Button onClick={() => edit.begin('span', zone.zone.id)}>
            {t('karta.pravka-karty.zone-span-change.action')}
          </Button>
        </span>
      ),
    },
  ]
}

// Вид зоны и её участок — через запятую: так её называют шапка разбора и строка «Что разобрать».
export function zoneTitle({ zone, kind }: MapZone, map: XpmMap): string {
  return `${t('karta.element.kind.caption', { kind })}, ${spanWords(zone, map)}`
}

interface ZoneReviewProps {
  map: XpmMap
  zone: MapZone
  // Адрес элемента, который открыть: дорожка зоны.
  onOpen: (address: string) => void
}

// Разбор зоны: что это, участок на карте, которую правят, «Что неясно», дорожки и «Как закрыть».
export function ZoneReview({ map, zone, onOpen }: ZoneReviewProps) {
  const lanes = zoneLanes(zone.zone, map)
  const edit = useMapEdit()
  const items = [
    ...spanItems(zone, map, edit),
    ...(zone.zone.note
      ? [{ label: t('karta.pravka-karty.zone-note.label'), value: zone.zone.note }]
      : []),
    ...(lanes.length > 0
      ? [
          {
            label: t('karta.pravka-karty.zone-lanes.label'),
            value: (
              <span className="flex flex-wrap gap-x-1">
                {lanes.map((lane) => (
                  <button
                    key={lane.id}
                    type="button"
                    onClick={() => onOpen(`lane-${lane.id}`)}
                    className="inline-flex items-center h-control -ml-1 px-1 rounded-control border-0 bg-transparent text-label text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
                  >
                    {lane.name}
                  </button>
                ))}
              </span>
            ),
          },
        ]
      : []),
    {
      label: t('karta.nakhodki-i-probely.zone-close.label'),
      value: t('karta.nakhodki-i-probely.zone-close.caption'),
    },
  ]
  return (
    <div className="flex flex-col gap-3 px-4">
      <h3 className="flex items-start gap-2 m-0 text-body-strong [overflow-wrap:anywhere]">
        <span className="flex-none mt-0.5">
          <SignSample sign={SAMPLE[zone.kind]} />
        </span>
        {zoneTitle(zone, map)}
      </h3>
      <p className="m-0 text-caption text-secondary">{t(WHAT[zone.kind])}</p>
      <DescriptionList layout="auto" items={items} />
    </div>
  )
}

interface ZonePanelProps {
  map: XpmMap
  zone: MapZone
  onOpen: (address: string) => void
  // Снять выбор: второй Esc и пустое место ведут на адрес карты.
  onClose: () => void
}

// Разбор зоны справа: своей панели элемента у зоны нет — нажатие на неё открывает разбор вида «Что разобрать». Над
// разбором, на виду, — «К следующей зоне» и место зоны по ходу карты.
export function ZonePanel({ map, zone, onOpen, onClose }: ZonePanelProps) {
  const [open, setOpen] = useState(true)
  // Esc по шагам, как у элемента: первый прячет панель — рамка у зоны остаётся, второй снимает выбор.
  useEscape('selection', onClose)
  const title = t('karta.nakhodki-i-probely.title.section-title')
  const next = nextZone(map, zone.zone.id)
  return (
    <SidePanel
      label={title}
      title={title}
      tabIcon={
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {VIEWS.findings.icon.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      }
      head={
        <div className="flex-none flex flex-col gap-3 pt-6 pb-4 px-4">
          <BackToList view="findings" />
          <h2 className="m-0 pr-12 text-section">{title}</h2>
          <div className="flex items-center gap-3">
            <Button
              disabled={next === undefined}
              data-tip={
                next === undefined ? t('karta.nakhodki-i-probely.no-zones.tooltip') : undefined
              }
              onClick={() => {
                if (next) onOpen(`zone-${next.id}`)
              }}
            >
              {t('karta.nakhodki-i-probely.next-zone.action')}
            </Button>
            <span role="status" className="text-body text-secondary tabular-nums">
              {t('karta.nakhodki-i-probely.zone-position.status', {
                position: zone.position,
                count: zone.count,
              })}
            </span>
          </div>
        </div>
      }
      bodyLabel={zoneTitle(zone, map)}
      resize={{
        label: t('karta.podrobnosti-elementa.width.aria'),
        tip: t('karta.podrobnosti-elementa.width.tooltip'),
      }}
      open={open}
      onOpenChange={setOpen}
      onEscape={() => setOpen(false)}
    >
      <ZoneReview map={map} zone={zone} onOpen={onOpen} />
    </SidePanel>
  )
}
