import { type ReactNode, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { PASSPORT_LABEL, passportRows, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { need } from '../lib/access'
import './map-plate.css'

interface MapPlateProps {
  passport: XpmMap['map']
  // Верх таблички в пикселях листа на 100 %: под дорожками.
  top: number
  onOpen: () => void
  // Размер таблички — окну карты: «Вся карта» держит в виду и её.
  onSize: (width: number, height: number) => void
}

// Табличка паспорта в левом нижнем углу карты, под дорожками, — нотация автора: поле и значение строкой. Нажатие
// открывает описание карты справа.
export function MapPlate({ passport, top, onOpen, onSize }: MapPlateProps) {
  const plate = useRef<HTMLButtonElement>(null)
  const size = useEffectEvent(onSize)
  const rows: { label: string; value: ReactNode }[] = [
    { label: t('karta.podrobnosti-elementa.passport-name.label'), value: passport.name },
    ...passportRows(passport).flatMap(({ field, value }) => {
      const row = {
        label: t(PASSPORT_LABEL[field]),
        value:
          typeof value === 'string'
            ? value
            : keyed(value, (line) => line).map(({ key, item }) => (
                <span key={key} className="block">
                  {item}
                </span>
              )),
      }
      const pair = passport.pair
        ? [{ label: t('karta.podrobnosti-elementa.passport-pair.label'), value: passport.pair }]
        : []
      return field === 'modality' ? [row, ...pair] : [row]
    }),
  ]

  // Меряется после каждой отрисовки: текст таблички меняется вместе с картой, а одинаковый размер окно не трогает.
  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = need(plate.current)
    size(offsetWidth, offsetHeight)
  })

  return (
    <button
      ref={plate}
      type="button"
      aria-label={t('karta.holst.summary-open.tooltip')}
      data-tip={t('karta.holst.summary-open.tooltip')}
      // С клавиатуры описание открывает кнопка островка: на карте одна остановка Tab — у знаков.
      tabIndex={-1}
      onClick={onOpen}
      className="xpm-plate"
      style={{ top }}
    >
      {rows.map(({ label, value }) => (
        <span key={label} className="xpm-plate-row">
          <span className="xpm-plate-field">{label}</span>
          <span className="xpm-plate-value">{value}</span>
        </span>
      ))}
    </button>
  )
}
