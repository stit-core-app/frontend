import type { MouseEvent } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { TextLink } from '@/shared/ui/link'
import { type SideView, VIEW_ID } from '../config/views'
import { footColumns } from '../lib/foot'
import { mapSigns } from '../lib/signs'
import {
  ChannelPlates,
  channelRows,
  type LegendChannel,
  type Sign,
  SignSample,
  signLabel,
} from './map-legend'
import './map-sheet-foot.css'

export type FootView = Extract<SideView, 'summary' | 'legend'>

interface MapSheetFootProps {
  map: XpmMap
  // Образцы плашек канала — те же, что у легенды в панели.
  channels?: readonly LegendChannel[] | undefined
  // Ширина карты, px на 100 %: табличка с легендой вместе не шире её трети.
  width: number
  // Открытый вид панели справа: табличка выбрана, пока открыто описание карты, легенда — пока открыта легенда.
  view: SideView | null
  // Проект и карта — для ссылки «Версия карты».
  where: { project: string; map: string }
  // Нажатие открывает вид в панели справа; from — кнопка, куда вернётся фокус, когда вид закроют.
  onOpen: (view: FootView, from: HTMLElement) => void
}

// Строки таблички — цель, модальность и граница «начало → конец»; пустого поля нет.
export function tableRows(passport: XpmMap['map']): [TextKey, string][] {
  const { start = '', end = '' } = passport.boundary ?? {}
  const rows: [TextKey, string][] = [
    ['karta.karta-processa.purpose.label', passport.purpose ?? ''],
    ['karta.karta-processa.modality.label', passport.modality],
    ['karta.karta-processa.boundary.label', start || end ? `${start} → ${end}`.trim() : ''],
  ]
  return rows.filter(([, value]) => value.length > 0)
}

// Пара «образец — смысл»: образец — в общей колонке образцов легенды, смысл — с одной вертикали у всех групп.
function SignPairs({ signs }: { signs: readonly Sign[] }) {
  return signs.map((sign) => (
    <div key={sign} className="xpm-foot-pair">
      <dt className="xpm-foot-sample">
        <SignSample sign={sign} />
      </dt>
      <dd>{signLabel(sign)}</dd>
    </div>
  ))
}

// Табличка и легенда на листе под последней дорожкой (MapLegend): паспорт карты и знаки этой карты, печатным кеглем
// 0,9 d. Нажатие открывает их же видом панели справа.
export function MapSheetFoot({
  map,
  channels = [],
  width,
  view,
  where,
  onOpen,
}: MapSheetFootProps) {
  const { nodes = [], lines = [], areas = [] } = mapSigns(map)
  const [point, other = point] = channels
  const rows = point && other ? channelRows(point, other) : []
  const own = keyed(map.legend ?? [], ({ sign }) => sign)
  const sizes = [nodes.length, rows.length, lines.length, areas.length, own.length]
  const count = sizes.reduce((sum, size) => sum + size, 0)
  // Колонок не больше, чем строк в самой длинной группе: ширина — по содержимому. Колонка образцов — по самой широкой
  // одиночной плашке канала, не уже 30 px панели: смысл каждой колонки у всех групп начинается с одной вертикали.
  // Смыслу — 124 px панели: длинные слова не рвутся посередине.
  const columns = Math.min(footColumns(width), Math.max(...sizes))
  const legend = {
    gridTemplateColumns: `repeat(${columns}, minmax(calc(30em / 14), max-content) calc(124em / 14))`,
  }
  const fields = tableRows(map.map)
  const press = (next: FootView) => (event: MouseEvent<HTMLButtonElement>) =>
    onOpen(next, event.currentTarget)
  const toggle = (kind: FootView) => ({
    'aria-expanded': view === kind,
    'aria-controls': view === kind ? VIEW_ID : undefined,
    onClick: press(kind),
  })
  return (
    <div className="xpm-foot-sheet">
      <div className="xpm-foot-part xpm-foot-table">
        <p className="xpm-foot-title">{map.map.name}</p>
        {fields.length > 0 && (
          <dl className="xpm-foot-fields">
            {fields.map(([label, value]) => (
              <div key={label} className="xpm-foot-field">
                <dt>{t(label)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <TextLink
          to="/projects/$project/maps/$map/version"
          params={where}
          className="xpm-foot-link"
        >
          {t('karta.karta-processa.version.link')}
        </TextLink>
        <button
          type="button"
          className="xpm-foot-press"
          aria-label={t('karta.holst.summary-open.tooltip')}
          data-tip={t('karta.holst.summary-open.tooltip')}
          {...toggle('summary')}
        />
      </div>
      {count === 0 ? null : (
        <div className="xpm-foot-part xpm-foot-legend" style={legend}>
          <p className="xpm-foot-title">{t('karta.karta-processa.legend.section-title')}</p>
          {nodes.length > 0 && (
            <dl className="xpm-foot-group">
              <SignPairs signs={nodes} />
            </dl>
          )}
          {rows.length > 0 && (
            <dl className="xpm-foot-group">
              {rows.map(({ label, plates }) => (
                // Пара плашек — колонку образцов не расширяет: её плашки и смысл идут в строку через две ячейки.
                <div
                  key={label}
                  className={plates.length > 1 ? 'xpm-foot-wide' : 'xpm-foot-pair'}
                  style={
                    plates.length > 1 ? { gridColumn: `span ${Math.min(columns, 2) * 2}` } : {}
                  }
                >
                  <dt className="xpm-foot-sample xpm-legend-chips">
                    <ChannelPlates plates={plates} />
                  </dt>
                  <dd>{t(label)}</dd>
                </div>
              ))}
            </dl>
          )}
          {lines.length > 0 && (
            <dl className="xpm-foot-group">
              <SignPairs signs={lines} />
            </dl>
          )}
          {areas.length > 0 && (
            <dl className="xpm-foot-group">
              <SignPairs signs={areas} />
            </dl>
          )}
          {own.length > 0 && (
            <dl className="xpm-foot-group">
              {own.map(({ key, item }) => (
                <div key={key} className="xpm-foot-pair">
                  <dt className="xpm-foot-sample xpm-foot-own">{item.sign}</dt>
                  <dd>{item.meaning}</dd>
                </div>
              ))}
            </dl>
          )}
          <button
            type="button"
            className="xpm-foot-press"
            aria-label={t('karta.holst.legend-open.tooltip')}
            data-tip={t('karta.holst.legend-open.tooltip')}
            {...toggle('legend')}
          />
        </div>
      )}
    </div>
  )
}
