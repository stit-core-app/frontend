import type { ReactNode } from 'react'
import { t } from '@/shared/i18n'
import { UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { MapSelection, Select } from '../model/selection'
import './map-zones.css'

type Zone = MapLayout['zones'][number]

// Выбрана ли эта зона: повторное нажатие снимает выбор, как у знака.
const chosen = (selected: MapSelection | null, id: string) =>
  selected?.kind === 'zone' && selected.id === id

const toggle = (selected: MapSelection | null, id: string, onSelect: Select) =>
  onSelect(chosen(selected, id) ? null : { kind: 'zone', id })

// Области серых зон и белых пятен: нажатие выбирает зону — справа её разбор. Кнопки, а не просто области: окно карты
// нажатие по кнопке пустым местом не считает и выбор не снимает. Чтецу зону называет подпись — она кнопка с текстом.
// Карта — одна остановка Tab, стрелки ведут по знакам: ни область, ни подпись в порядок Tab не встают.
export function ZoneHits({
  zones,
  selected,
  onSelect,
}: {
  zones: readonly Zone[]
  selected: MapSelection | null
  onSelect: Select
}) {
  return zones.map(({ id, unknown, box: [left, top, right, bottom] }) => (
    <button
      key={id}
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      className="xpm-zone-hit"
      data-zone={id}
      data-blank={unknown || undefined}
      data-on={chosen(selected, id) || undefined}
      style={{
        left: left * UNIT,
        top: top * UNIT,
        width: (right - left) * UNIT,
        height: (bottom - top) * UNIT,
      }}
      onClick={() => toggle(selected, id, onSelect)}
    />
  ))
}

// Подпись зоны и знак «?» белого пятна — кнопки: нажатие выбирает зону. Пока зона выбрана, подсказки о виде нет —
// справа её разбор.
export function ZoneButton({
  id,
  blank,
  mark = false,
  selected,
  onSelect,
  children,
}: {
  id: string
  blank: boolean
  // Знак «?»: подпись уже называет зону чтецу, знак — только для мыши.
  mark?: boolean
  selected: MapSelection | null
  onSelect: Select
  children: ReactNode
}) {
  const on = chosen(selected, id)
  const tip = blank
    ? t('karta.karta-processa.area-blank.tooltip')
    : t('karta.karta-processa.area-grey-zone.tooltip')
  return (
    <button
      type="button"
      className="xpm-zone-btn"
      data-zone={id}
      aria-pressed={mark ? undefined : on}
      aria-hidden={mark || undefined}
      tabIndex={-1}
      data-tip={on ? undefined : tip}
      onClick={() => toggle(selected, id, onSelect)}
    >
      {children}
    </button>
  )
}
