import { createFileRoute, getRouteApi, Link } from '@tanstack/react-router'
import { useId, useRef, useState } from 'react'
import type { ProjectMap } from '@/entities/project'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SearchIcon } from '@/shared/ui/icon'
import { TextLink } from '@/shared/ui/link'
import { fieldLine } from '@/shared/ui/text-input'

const projectRoute = getRouteApi('/_cabinet/projects/$project')

export const Route = createFileRoute('/_cabinet/projects/$project/')({
  staticData: {
    loading: {
      title: 'proekty.karty-v-proekte.loading.title',
      status: 'proekty.karty-v-proekte.loading-initial.status',
      failed: {
        message: 'proekty.karty-v-proekte.error-load.inline-message',
        retry: 'proekty.karty-v-proekte.retry.action',
      },
    },
  },
  component: ProjectMapsPage,
})

// Карточки делят ширину листа: в ряд — все карты, если каждой хватает 360; три (две) в ряд и на узком листе, но не
// у́же 216. Лишний 1 px — запас на округление долей: без него последняя карточка ушла бы в следующий ряд.
function columns(count: number): string {
  const share = `calc((100% - ${count - 1} * var(--space-lg) - 1px) / ${count})`
  const three = 'min(var(--size-card-min), calc((100% - 2 * var(--space-lg) - 1px) / 3))'
  return `repeat(auto-fill, minmax(min(100%, max(216px, ${three}, ${share})), 1fr))`
}

// Фокус — кольцом внутрь по краю карточки: снаружи его срезал бы край заготовки превью.
const STRETCHED =
  'text-primary no-underline outline-none after:absolute after:inset-0 after:rounded-sheet group-hover:underline decoration-[length:var(--border-width-default)] underline-offset-[var(--space-3xs)] focus-visible:after:outline-solid focus-visible:after:outline-focus focus-visible:after:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:after:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

const MONTHS = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })

// Поиск — когда карт больше шести: меньше видно и так, поле над ними лишнее.
const SEARCH_AFTER = 6

// Ветка модальности в реестре — у слова и у подсказки: «как есть» — other.
const MODALITY_TIP: Record<ProjectMap['modality'], string> = {
  'как есть': 'other',
  'как будет': 'tobe',
  гибрид: 'hybrid',
}

// Подсказки в карточке — над растянутой ссылкой карточки: иначе наведение достаётся ссылке.
const TIP = 'relative z-raised'

// Время правки приходит строкой, как в файле правок; карточке нужен только день — без сдвига часовым поясом.
function changeDay(at: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(at)
  if (!day) return at
  return MONTHS.format(new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))))
}

function ProjectMapsPage() {
  const { slug, name, archived, maps, mapsTotal } = projectRoute.useLoaderData()
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const needle = query.trim().toLocaleLowerCase('ru')
  // Карточки — по названию процесса, как в макете, а не в порядке ответа бэкенда.
  const byName = maps.toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
  const found = byName.filter((map) => map.name.toLocaleLowerCase('ru').includes(needle))
  const placeholder = t('proekty.karty-proekta.search.placeholder')
  return (
    <div className="flex flex-col gap-8">
      <h1 className="m-0 text-title-lg">
        {t('proekty.karty-proekta.title.title', { project: name })}
      </h1>
      {archived && (
        <div className="max-w-text-max">
          <Alert tone="info" title={t('app.shell.alert-info.label')}>
            <p>{t('proekty.karty-v-proekte.read-only.inline-message')}</p>
            <p>
              <TextLink to="/">{t('proekty.karty-v-proekte.read-only-projects.link')}</TextLink>
            </p>
          </Alert>
        </div>
      )}
      {maps.length === 0 ? (
        <EmptyState>{t('proekty.karty-v-proekte.empty-first-run.empty')}</EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {maps.length > SEARCH_AFTER && (
            <div className="relative w-card max-w-full">
              <SearchIcon className="absolute left-3 top-2 text-icon-subtle pointer-events-none" />
              <input
                ref={search}
                type="search"
                aria-label={placeholder}
                placeholder={placeholder}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className={cn(
                  'h-control',
                  fieldLine({}),
                  'pl-10 [&::-webkit-search-cancel-button]:appearance-none',
                )}
              />
            </div>
          )}
          {found.length === 0 ? (
            <EmptyState
              action={
                <Button
                  onClick={() => {
                    setQuery('')
                    search.current?.focus()
                  }}
                >
                  {t('proekty.karty-v-proekte.search-reset.action')}
                </Button>
              }
            >
              {t('proekty.karty-v-proekte.search-empty.empty')}
            </EmptyState>
          ) : (
            // Число карт для ширины — по всем картам, а не по найденным: при поиске карточки не меняют размер.
            <ul
              className="grid gap-6 m-0 p-0 list-none"
              style={{ gridTemplateColumns: columns(maps.length) }}
            >
              {found.map((map) => (
                <li key={map.slug} className="flex min-w-0">
                  <MapCard project={slug} map={map} />
                </li>
              ))}
            </ul>
          )}
          {mapsTotal > maps.length && (
            <p className="m-0 text-caption text-secondary">
              {t('proekty.karty-v-proekte.overflow-many.status', {
                shown: maps.length,
                total: mapsTotal,
              })}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// Вся карточка ведёт на карту: ссылка названия растянута на неё, ссылка на правки лежит над ней.
function MapCard({ project, map }: { project: string; map: ProjectMap }) {
  const params = { project, map: map.slug }
  const title = useId()
  return (
    <article
      aria-labelledby={title}
      className="group relative flex flex-col flex-1 min-w-0 overflow-hidden rounded-sheet border border-subtle bg-surface transition-colors hover:border-strong-hover active:bg-row-hover"
    >
      <h2 id={title} className="m-0 pt-5 pr-4 pb-4 pl-5 text-body-strong">
        <Link to="/projects/$project/maps/$map" params={params} className={STRETCHED}>
          {map.name}
        </Link>
      </h2>
      <div
        aria-hidden="true"
        className="w-[calc(100%-4px)] aspect-[9/7] max-h-[max(240px,calc(100vh-436px))] px-0.5 box-content overflow-hidden bg-sheet"
      />
      <div className="flex flex-1 flex-col items-start gap-2 pt-4 px-5 pb-5">
        {/* Метки — одной строкой плашками: модальность у каждой карты, «Устойчивая» и «Только для чтения» — только у
            таких; у черновика метки статуса нет. */}
        <div className="flex items-center gap-2 max-w-full overflow-hidden">
          <span
            className={cn(TIP, 'flex-none')}
            data-tip={t('proekty.karty-proekta.modality.tooltip', {
              modality: MODALITY_TIP[map.modality],
            })}
          >
            <Badge>
              {t('proekty.karty-proekta.modality.caption', {
                modality: MODALITY_TIP[map.modality],
              })}
            </Badge>
          </span>
          {map.status === 'stable' && (
            <span
              className={cn(TIP, 'flex-none')}
              data-tip={t('proekty.karty-proekta.stable.tooltip')}
            >
              <Badge>{t('proekty.karty-proekta.stable.status')}</Badge>
            </span>
          )}
          {map.readOnly && (
            <span
              className={cn(TIP, 'flex-none')}
              data-tip={t('proekty.karty-proekta.read-only.tooltip')}
            >
              <Badge muted>{t('proekty.karty-proekta.read-only.status')}</Badge>
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1 self-stretch min-w-0">
          {/* Цель — одной строкой: сокращённую многоточием подсказка показывает целиком. */}
          {map.purpose === undefined ? (
            <p className="m-0 min-w-0 truncate text-body text-secondary">
              {t('proekty.karty-proekta.no-purpose.caption')}
            </p>
          ) : (
            <p
              className={cn(TIP, 'm-0 min-w-0 truncate text-body text-primary')}
              data-tip={map.purpose}
              data-tip-overflow=""
            >
              {map.purpose}
            </p>
          )}
          {map.lastChange && (
            <span className="text-caption text-secondary">
              {t('proekty.karty-proekta.last-change.caption', {
                date: changeDay(map.lastChange.at),
              })}
            </span>
          )}
        </div>
        {map.pending > 0 && (
          <TextLink
            to="/projects/$project/maps/$map/changes"
            params={params}
            className="relative z-raised"
          >
            {t('proekty.karty-proekta.changes.link', { count: map.pending })}
          </TextLink>
        )}
      </div>
    </article>
  )
}
