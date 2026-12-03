import { corridorAt, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { half, UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { MapSelection, Select } from '../model/selection'
import './corridor-hits.css'

// Слова о коридоре по именам событий начала и конца; события нет на карте — его id. Конца нет — коридор открыт.
export function corridorWords(map: XpmMap, id: string) {
  const found = corridorAt(map, `corridor-${id}`)
  const corridor = found?.corridor
  return {
    open: corridor?.to === undefined ? 'true' : 'false',
    from: found?.from?.name ?? corridor?.from ?? id,
    to: found?.to?.name ?? corridor?.to ?? '',
  }
}

// Куски полосы между знаками её событий, в d: знаки на полосе нажимаются сами, коридор — мимо них.
export function corridorParts(
  layout: MapLayout,
  { x0, x1, open }: MapLayout['corridors'][number],
  inside: string | undefined,
): [number, number][] {
  const sign = (id: string | undefined) => layout.nodes.find(({ node }) => node.id === id)
  const event = sign(inside)
  const end = x1 + (open ? 0.5 : 0)
  const step = event ? half(event.node) : 0
  const cuts = event && event.x > x0 && event.x < x1 ? [[event.x - step, event.x + step]] : []
  const parts: [number, number][] = []
  let from = x0 + 0.6
  for (const [left = 0, right = 0] of cuts) {
    parts.push([from, left])
    from = right
  }
  parts.push([from, open ? end : x1 - 0.6])
  return parts.filter(([left, right]) => right > left)
}

interface CorridorHitsProps {
  map: XpmMap
  layout: MapLayout
  selected: MapSelection | null
  onSelect: Select
}

// Полосы коридоров нажимаются: нажатие выбирает коридор — справа его панель, второе снимает выбор. С клавиатуры к
// коридору ведёт его событие, как к линии — её концы: полоса не берёт остановку Tab.
export function CorridorHits({ map, layout, selected, onSelect }: CorridorHitsProps) {
  return layout.corridors.map((band) => {
    const { id, x0, x1, y, open } = band
    const pressed = selected?.kind === 'corridor' && selected.id === id
    const inside = map.corridors?.find((corridor) => corridor.id === id)?.event
    return (
      <button
        key={id}
        type="button"
        tabIndex={-1}
        className="xpm-corridor-hit"
        data-corridor={id}
        aria-label={t('karta.karta-processa.corridor.aria', corridorWords(map, id))}
        aria-pressed={pressed}
        data-tip={t('karta.karta-processa.area-corridor.tooltip')}
        onClick={() => onSelect(pressed ? null : { kind: 'corridor', id })}
        style={{
          left: x0 * UNIT,
          top: (y - 0.25) * UNIT,
          width: (x1 - x0 + (open ? 0.5 : 0)) * UNIT,
          height: 0.5 * UNIT,
        }}
      >
        {corridorParts(layout, band, inside).map(([left, right]) => (
          <span
            key={left}
            aria-hidden="true"
            className="xpm-corridor-part"
            style={{ left: (left - x0) * UNIT, width: (right - left) * UNIT }}
          />
        ))}
      </button>
    )
  })
}
