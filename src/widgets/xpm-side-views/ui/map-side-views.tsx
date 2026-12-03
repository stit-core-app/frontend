import type { ReactNode } from 'react'
import { searchMap, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { Counter } from '@/shared/ui/badge'
import { SidePanel } from '@/shared/ui/side-panel'
import { type SideView, VIEW_ID, VIEWS } from '../config/views'
import { mapSigns } from '../lib/signs'
import { type LegendChannel, MapLegend } from './map-legend'
import { MapSearch, type SearchTarget } from './map-search'
import { MapSummary } from './map-summary'

interface MapSideViewsProps {
  view: SideView
  map: XpmMap
  // Образцы плашек канала для легенды: слово и значок даёт правило полотна.
  channels?: readonly LegendChannel[] | undefined
  // Запрос поиска живёт у страницы: открыли поиск снова — прежний запрос на месте.
  query?: string
  onQuery?: (query: string) => void
  onOpen?: (target: SearchTarget) => void
  // Куда вернуть фокус при закрытии; без него — на иконку вида на островке.
  back?: HTMLElement | null
  // Виды со своими данными — комментарии и «Что разобрать»: тело и число в шапке даёт страница.
  views?: Partial<Record<SideView, { body: ReactNode; count?: number }>>
  onClose: () => void
}

// Виды справа — одна рамка панели над картой. «Скрыть панель» и Esc закрывают вид, фокус встаёт туда, откуда вид
// открыли: на иконку островка или, после «/», на прежнее место на карте.
export function MapSideViews({
  view,
  map,
  channels,
  query = '',
  onQuery,
  onOpen,
  back = null,
  views = {},
  onClose,
}: MapSideViewsProps) {
  const title = t(VIEWS[view].title)
  const own = views[view]
  const rows = view === 'search' ? searchMap(map, query) : null
  const close = () => {
    const target = back?.isConnected
      ? back
      : document.querySelector<HTMLElement>(`[role="toolbar"] [aria-controls="${VIEW_ID}"]`)
    target?.focus()
    onClose()
  }
  return (
    <SidePanel
      id={VIEW_ID}
      label={title}
      title={title}
      head={
        <div className="flex-none flex items-center gap-2 h-control mt-6 mb-1 pl-4 pr-16">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="flex-none size-icon-md text-icon-subtle"
          >
            {VIEWS[view].icon.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          <h2 className="m-0 min-w-0 truncate text-section">{title}</h2>
          {rows !== null && <Counter count={rows.length} />}
          {own?.count !== undefined && <Counter count={own.count} />}
        </div>
      }
      bodyFocus={view !== 'search'}
      resize={{
        label: t('karta.podrobnosti-elementa.width.aria'),
        tip: t('karta.podrobnosti-elementa.width.tooltip'),
      }}
      open
      onOpenChange={(next) => {
        if (!next) close()
      }}
      onEscape={close}
    >
      {own ? (
        own.body
      ) : view === 'search' ? (
        <MapSearch
          query={query}
          rows={rows}
          onQuery={(next) => onQuery?.(next)}
          onOpen={(target) => onOpen?.(target)}
        />
      ) : view === 'summary' ? (
        <MapSummary passport={map.map} />
      ) : (
        <MapLegend legend={map.legend} signs={mapSigns(map)} channels={channels} />
      )}
    </SidePanel>
  )
}
