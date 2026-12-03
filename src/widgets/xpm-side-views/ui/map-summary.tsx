import { PASSPORT_LABEL, passportRows, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { DescriptionList } from '@/shared/ui/description-list'

// Описание карты: название, версия строкой под тихой линией — со статусом словом, ниже — поля метода.
export function MapSummary({ passport }: { passport: XpmMap['map'] }) {
  const fields = passportRows(passport).map(({ field, value }) => ({
    label: t(PASSPORT_LABEL[field]),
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
      <h3 className="m-0 min-w-0 text-section [overflow-wrap:anywhere]">{passport.name}</h3>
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
                value: t('karta.opisanie-karty.version-current.caption', {
                  status: passport.status,
                }),
              },
            ]}
          />
        </div>
        {/* Зафиксированных версий нет: кнопка в фокусе объясняет почему, но ничего не открывает. */}
        <button
          type="button"
          aria-disabled="true"
          data-tip={t('karta.opisanie-karty.versions-none.tooltip')}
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
