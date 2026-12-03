import { type FilterView, lineLit } from '@/features/channel-filter'
import { nth } from '../lib/access'
import { UNIT } from '../lib/geometry'
import type { MapText } from '../lib/labels'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import { MapLine } from './map-lines'
import './map-filter.css'

// Подписи, которые стоят на линии: они бледнеют вместе с ней.
const LINE_TEXTS = new Set<MapText['kind']>(['line', 'branch', 'channel', 'delay'])

// Знак под фильтром: не подошёл — бледнее, но на месте.
export const nodeMark = (filter: FilterView | null | undefined, id: string) =>
  filter?.on && !filter.pass.has(id) ? 'dim' : undefined

// Подпись под фильтром: на линии — бледнее, если ни один конец линии не ярко; отметка узла — как её узел. Зоны,
// этапы и ряды фильтр не трогает.
export function textMark(filter: FilterView | null | undefined, text: MapText, model: Model) {
  if (!filter?.on) return undefined
  if (text.kind === 'joint') return nodeMark(filter, text.key)
  if (!LINE_TEXTS.has(text.kind)) return undefined
  const { from, to } = nth(model.wires, Number(text.key))
  return lineLit(filter, from, to) ? undefined : 'dim'
}

// Линии с ярким концом — поверх бледного слоя линий, полной тушью и с остриями.
export function FilterLines({ layout, filter }: { layout: MapLayout; filter: FilterView }) {
  const { width, height } = layout
  return (
    <svg
      className="xpm-flt-lines"
      width={width * UNIT}
      height={height * UNIT}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {layout.lines
        .filter(({ wire }) => lineLit(filter, wire.from, wire.to))
        .map((line) => (
          <MapLine key={line.wire.n} line={line} />
        ))}
    </svg>
  )
}
