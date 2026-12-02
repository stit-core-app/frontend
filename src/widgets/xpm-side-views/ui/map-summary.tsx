import { MapStatus } from '@/entities/project'
import type { XpmMap } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { DescriptionList } from '@/shared/ui/description-list'
import { type PassportField, passportRows } from '../lib/passport'

const LABEL: Record<PassportField, TextKey> = {
  system: 'karta.podrobnosti-elementa.passport-system.label',
  purpose: 'karta.podrobnosti-elementa.passport-purpose.label',
  position: 'karta.podrobnosti-elementa.passport-position.label',
  modality: 'karta.karta-processa.modality.label',
  perspective: 'karta.podrobnosti-elementa.passport-perspective.label',
  start: 'karta.podrobnosti-elementa.passport-start.label',
  end: 'karta.podrobnosti-elementa.passport-end.label',
  context: 'karta.podrobnosti-elementa.passport-context.label',
  authors: 'karta.podrobnosti-elementa.passport-authors.label',
}

// Место слова статуса в строке версии: слово — элементом, тем же, что у карты в списке карт проекта.
const MARK = '\u0000'

// Описание карты: название и статус словом, версия строкой под тихой линией, ниже — поля метода.
export function MapSummary({ passport }: { passport: XpmMap['map'] }) {
  const status = <MapStatus status={passport.status} readOnly={false} />
  const [before = '', after = ''] = t('karta.opisanie-karty.version-current.caption', {
    status: MARK,
  }).split(MARK)
  const fields = passportRows(passport).map(({ field, value }) => ({
    label: t(LABEL[field]),
    value:
      typeof value === 'string'
        ? value
        : keyed(value, (line) => line).map(({ key, item }) => (
            <span key={key} className="block">
              {item}
            </span>
          )),
  }))
  return (
    <div className="flex flex-col gap-4 px-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
        <h3 className="m-0 min-w-0 text-section [overflow-wrap:anywhere]">{passport.name}</h3>
        <span className="text-body text-secondary whitespace-nowrap">{status}</span>
      </div>
      <section
        aria-label={t('karta.opisanie-karty.version.label')}
        className="flex flex-col items-start gap-1 py-3 border-t border-subtle"
      >
        <div className="self-stretch">
          <DescriptionList
            layout="auto"
            items={[
              {
                label: t('karta.opisanie-karty.version.label'),
                value: (
                  <>
                    {before}
                    {status}
                    {after}
                  </>
                ),
              },
            ]}
          />
        </div>
        {/* Зафиксированных версий нет: кнопка в фокусе объясняет почему, но ничего не открывает. */}
        <button
          type="button"
          aria-disabled="true"
          title={t('karta.opisanie-karty.versions-none.tooltip')}
          className="inline-flex items-center gap-2 h-control -ml-2.25 px-2 border border-transparent rounded-control bg-transparent text-label text-disabled cursor-default"
        >
          {t('karta.opisanie-karty.versions.action')}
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
            <path d="M6 9l6 6l6 -6" />
          </svg>
        </button>
      </section>
      <DescriptionList layout="auto" items={fields} />
    </div>
  )
}
