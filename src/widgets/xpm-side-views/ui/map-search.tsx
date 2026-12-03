import { useLayoutEffect, useRef } from 'react'
import type { SearchPart, SearchRow, SearchSign } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { cn, keyed } from '@/shared/lib'
import { Icon, SearchIcon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { fieldLine } from '@/shared/ui/text-input'
import { SEARCH_FIELD_ID } from '../config/views'
import { SignSample } from './map-legend'

export type SearchTarget = SearchRow['target']

interface MapSearchProps {
  query: string
  // Строки по запросу; null — запрос пустой или из одной буквы.
  rows: readonly SearchRow[] | null
  onQuery: (query: string) => void
  onOpen: (target: SearchTarget) => void
}

// Знак строки — как в легенде; у дорожки знака нет.
const SAMPLE = {
  point: 'sign-point',
  event: 'sign-event',
  trigger: 'sign-trigger',
  link: 'line-flow-solid',
  zone: 'area-grey-zone',
  blank: 'area-blank',
} as const satisfies Partial<Record<SearchSign, string>>

const ROW =
  'flex w-full gap-2 py-2 px-2 border-0 rounded-control bg-transparent text-left text-body text-primary cursor-pointer hover:bg-control-hover active:bg-control-active'

// Поиск по карте — вид справа: поле, строки результатов с отрывками полей; строка открывает элемент.
export function MapSearch({ query, rows, onQuery, onOpen }: MapSearchProps) {
  const field = useRef<HTMLInputElement>(null)
  // Открыли вид — курсор в поле, прежний запрос выделен: новое слово его заменит.
  useLayoutEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <div className="relative">
        <SearchIcon className="absolute left-3 top-2 text-icon-subtle pointer-events-none" />
        <input
          ref={field}
          id={SEARCH_FIELD_ID}
          type="search"
          aria-label={t('karta.poisk-po-karte.field.aria')}
          placeholder={t('karta.poisk-po-karte.field.placeholder')}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          className={cn(
            'h-control',
            fieldLine({}),
            'pl-10 pr-10 [&::-webkit-search-cancel-button]:appearance-none',
          )}
        />
        {query !== '' && (
          <span className="absolute right-0 top-0">
            <IconButton
              label={t('karta.poisk-po-karte.clear.tooltip')}
              onClick={() => {
                onQuery('')
                field.current?.focus()
              }}
            >
              <Icon>
                <path d="M18 6l-12 12" />
                <path d="M6 6l12 12" />
              </Icon>
            </IconButton>
          </span>
        )}
      </div>
      <div role="status">
        {rows === null ? (
          <p className="m-0 text-body text-secondary">{t('karta.poisk-po-karte.start.empty')}</p>
        ) : rows.length === 0 ? (
          <p className="m-0 text-body text-secondary">
            {t('karta.poisk-po-karte.none.empty', { query: query.trim() })}
          </p>
        ) : (
          <span className="sr-only">
            {t('karta.poisk-po-karte.found.status', { count: rows.length })}
          </span>
        )}
      </div>
      {rows !== null && rows.length > 0 && (
        <ul className="flex flex-col m-0 p-0 list-none">
          {rows.map((row) => (
            <li key={row.key}>
              <button type="button" className={ROW} onClick={() => onOpen(row.target)}>
                <span className="flex-none pt-0.5">
                  {row.sign === 'lane' ? (
                    <span className="xpm-legend-sign" />
                  ) : (
                    <SignSample sign={SAMPLE[row.sign]} />
                  )}
                </span>
                <span className="flex flex-col min-w-0 gap-0.5">
                  <span className="text-body-strong">
                    <Parts parts={row.name} />
                  </span>
                  {row.hits.map((hit) => (
                    <span key={hit.label} className="text-caption text-secondary">
                      {hit.label}: <Parts parts={hit.parts} />
                    </span>
                  ))}
                  {row.more.length > 0 && (
                    <span className="text-caption text-secondary">
                      {t('karta.poisk-po-karte.more.caption', { fields: row.more.join(', ') })}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Parts({ parts }: { parts: readonly SearchPart[] }) {
  return keyed(parts, (part) => `${part.hit ? '+' : '-'}${part.text}`).map(({ key, item }) =>
    item.hit ? (
      <mark key={key} className="bg-highlight text-primary">
        {item.text}
      </mark>
    ) : (
      <span key={key}>{item.text}</span>
    ),
  )
}
