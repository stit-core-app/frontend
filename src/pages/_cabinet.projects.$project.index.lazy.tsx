import { createLazyFileRoute, getRouteApi, Link } from '@tanstack/react-router'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import type { ProjectMap } from '@/entities/project'
import { AddMap } from '@/features/xpm-add-map'
import { t } from '@/shared/i18n'
import { changeDay, cn, invariant } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SearchIcon } from '@/shared/ui/icon'
import { TextLink } from '@/shared/ui/link'
import { fieldLine } from '@/shared/ui/text-input'

const projectRoute = getRouteApi('/_cabinet/projects/$project')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/')({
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

function ProjectMapsPage() {
  const { id, slug, name, archived, maps, mapsTotal } = projectRoute.useLoaderData()
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const needle = query.trim().toLocaleLowerCase('ru')
  // Карточки — по названию процесса, как в макете, а не в порядке ответа бэкенда.
  const byName = maps.toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
  const found = byName.filter((map) => map.name.toLocaleLowerCase('ru').includes(needle))
  const placeholder = t('proekty.karty-proekta.search.placeholder')
  return (
    <div className="flex flex-col gap-8">
      {/* «Добавить карту» — в шапке справа; проект в архиве только читают, кнопки нет. */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="m-0 text-title-lg">
          {t('proekty.karty-proekta.title.title', { project: name })}
        </h1>
        {!archived && <AddMap project={{ id, slug, maps }} />}
      </div>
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

// Холст карты — отдельная часть приложения: она грузится, когда первая карточка подходит к экрану.
const ProjectMapPreview = lazy(() =>
  import('@/widgets/xpm-canvas').then((canvas) => ({ default: canvas.ProjectMapPreview })),
)

// Миниатюра карты — «Вся карта» маленькой и неподвижной, без островка и нажатий. Карта запрашивается, когда карточка
// подходит к экрану; до того и пока карта грузится — бумага рамки.
function MapThumb({ project, map, version }: { project: string; map: string; version: number }) {
  const frame = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near) return
    const node = frame.current
    invariant(node, 'рамка миниатюры на странице')
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setNear(true)
      },
      { rootMargin: '200px' },
    )
    seen.observe(node)
    return () => seen.disconnect()
  }, [near])
  return (
    <div
      ref={frame}
      aria-hidden="true"
      className="w-[calc(100%-4px)] aspect-[9/7] max-h-[max(240px,calc(100vh-436px))] px-0.5 box-content overflow-hidden bg-sheet"
    >
      {near && (
        <Suspense fallback={null}>
          <ProjectMapPreview project={project} map={map} version={version} />
        </Suspense>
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
      <MapThumb project={project} map={map.slug} version={map.version} />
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
