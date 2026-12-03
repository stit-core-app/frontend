import { t } from '@/shared/i18n'
import { nth } from '../lib/access'
import { UNIT } from '../lib/geometry'
import type { MapLayout } from '../lib/layout'
import type { Model } from '../lib/model'
import type { MapSelection, Select } from '../model/selection'
import { Icon } from './icon'
import { laneTone } from './map-sheet'

interface LaneColumnProps {
  lanes: Model['lanes']
  places: MapLayout['lanes']
  selected: MapSelection | null
  onSelect: Select
  // Без подробностей у дорожки только имя: пометки «внешний» нет.
  brief?: boolean
}

// Ячейка имени дорожки для замера: те же поля и строки, что у ячейки столбца, — по ней дорожка не ниже имени.
export function LaneCell({ lane, brief }: { lane: Model['lanes'][number]; brief: boolean }) {
  return (
    <div className="xpm-lane-cell">
      <span className="xpm-role">
        <Icon form={lane.form} size={16} />
        {lane.name}
      </span>
      {lane.external && !brief && <span className="xpm-external">внешний</span>}
    </div>
  )
}

// Имена дорожек слева на карте.
export function LaneColumn({ lanes, places, selected, onSelect, brief = false }: LaneColumnProps) {
  return (
    <ul aria-label="Дорожки">
      {lanes.map(({ id, name, form, external }, index) => {
        const { top, bottom } = nth(places, index)
        const pressed = selected?.kind === 'lane' && selected.id === id
        return (
          <li
            key={id}
            className="xpm-lane"
            style={{
              top: top * UNIT,
              height: (bottom - top) * UNIT,
              background: laneTone(index),
            }}
          >
            <button
              type="button"
              className="xpm-role"
              aria-roledescription="дорожка"
              aria-pressed={pressed}
              data-tip={pressed ? undefined : t('karta.karta-processa.area-lane.tooltip')}
              onClick={() => onSelect({ kind: 'lane', id })}
            >
              <Icon form={form} size={16} />
              {name}
            </button>
            {external && !brief && <span className="xpm-external">внешний</span>}
          </li>
        )
      })}
    </ul>
  )
}
