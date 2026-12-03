import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi, Link } from '@tanstack/react-router'
import { lazy, type ReactNode, Suspense, useEffect, useId, useRef, useState } from 'react'
import {
  type ProjectMap,
  type ProjectSummary,
  projectQueryOptions,
  projectsQueryOptions,
} from '@/entities/project'
import { ProjectMenu, useProjectArchive } from '@/features/archive-project'
import { t } from '@/shared/i18n'
import { changeDay, cn, invariant } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { CardGrid } from '@/shared/ui/card-grid'
import { EmptyState } from '@/shared/ui/empty-state'
import { TextLink } from '@/shared/ui/link'
import { Tabs, tabId } from '@/shared/ui/tabs'

const route = getRouteApi('/_cabinet/')

export const Route = createLazyFileRoute('/_cabinet/')({
  component: ProjectsPage,
})

// Ссылка имени растянута на всю плитку; фокус — кольцом внутрь по её краю: снаружи его срезал бы край снимка.
const STRETCHED =
  'text-primary no-underline outline-none after:absolute after:inset-0 after:rounded-sheet group-hover:underline decoration-[length:var(--border-width-default)] underline-offset-[var(--space-3xs)] focus-visible:after:outline-solid focus-visible:after:outline-focus focus-visible:after:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:after:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

// Ссылки карт и меню проекта — над растянутой ссылкой плитки: иначе нажатие досталось бы ей.
const ABOVE = 'relative z-raised'

// Карт ссылками в плитке — не больше трёх; остальные — на экране карт проекта.
const LINKS = 3

type Tab = 'active' | 'archived'

// Сведения плитки — части через «·», как в реестре: число карт в работе, последняя правка и неразобранные правки.
// Чего бэкенд не прислал, той части нет; карт нет — об этом говорит место снимка; неразобранных нет — нет и части.
function factsOf({ maps, lastChange, pending }: ProjectSummary): string {
  const parts: string[] = []
  if (maps !== undefined && maps > 0) {
    parts.push(t('proekty.proekty-zakazchikov.maps.caption', { count: maps }))
  }
  if (lastChange !== undefined) {
    parts.push(
      t('proekty.proekty-zakazchikov.last-change.caption', { date: changeDay(lastChange) }),
    )
  }
  if (pending > 0) parts.push(t('proekty.proekty-zakazchikov.changes.caption', { count: pending }))
  return parts.join(' · ')
}

// Список — как его отдал бэкенд: встроенные проекты первыми, за ними проекты заказчиков. Вкладки — только когда в
// архиве что-то есть; встроенные всегда в работе. Пустота — о проектах заказчиков: их подключает агент.
function ProjectsPage() {
  // Список — из кеша запроса, который заполнил загрузчик: архив и возврат перечитывают его, и строки встают на свои
  // вкладки без перезагрузки.
  const {
    data: { projects, total },
  } = useSuspenseQuery(projectsQueryOptions())
  const archive = useProjectArchive()
  const { tab } = route.useSearch()
  const navigate = route.useNavigate()
  const title = useId()
  const panel = useId()
  const tabs = projects.some(({ archived }) => archived)
  const selected: Tab = tabs && tab === 'archived' ? 'archived' : 'active'
  const shown = projects.filter(({ archived }) => archived === (selected === 'archived'))
  const customers = projects.filter(({ builtin }) => !builtin)
  const open = (next: Tab) => {
    void navigate({ search: next === 'archived' ? { tab: 'archived' } : {} })
  }

  // Пока проектов заказчиков нет, после встроенных — пунктирная плитка: заказчиков подключает агент.
  const invite = customers.length === 0
  const list = (shown.length > 0 || invite) && (
    // Плитки — сеткой карт проекта; пунктирная плитка — в счёт ширины, как остальные.
    <CardGrid count={shown.length + (invite ? 1 : 0)} className="mt-6 mb-0">
      {shown.map((project) => (
        <li key={project.id} className="flex min-w-0">
          <ProjectTile
            project={project}
            menu={
              !project.builtin && (
                <ProjectMenu project={project} onPick={(op) => void archive.run(project, op)} />
              )
            }
          />
        </li>
      ))}
      {customers.length === 0 && (
        <li className="flex min-w-0">
          <div className="flex flex-1 flex-col items-center justify-center rounded-sheet border border-dashed border-strong">
            <EmptyState
              action={
                <TextLink to="/learning">{t('proekty.vse-proekty.to-learning.link')}</TextLink>
              }
            >
              {t('proekty.vse-proekty.empty-first-run.empty')}
            </EmptyState>
          </div>
        </li>
      )}
    </CardGrid>
  )

  return (
    <>
      <h1 id={title} className="m-0 text-title-lg">
        {t('proekty.proekty-zakazchikov.title.title')}
      </h1>
      {tabs && (
        <div className="max-w-text-max mt-6">
          <Tabs
            labelledBy={title}
            panel={panel}
            selected={selected}
            onSelect={open}
            items={[
              { id: 'active', title: t('proekty.proekty-zakazchikov.active.tab') },
              { id: 'archived', title: t('proekty.proekty-zakazchikov.archived.tab') },
            ]}
          />
        </div>
      )}
      {archive.failed && (
        <div className="max-w-text-max mt-6">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>
              {t('proekty.vse-proekty.error-action.inline-message', {
                op: archive.failed.op === 'archive' ? 'archive' : 'other',
              })}
            </p>
            <div className="mt-3">
              <Button onClick={archive.retry}>
                {t('proekty.vse-proekty.action-retry.action')}
              </Button>
            </div>
          </Alert>
        </div>
      )}
      {tabs ? (
        <div role="tabpanel" id={panel} aria-labelledby={tabId(panel, selected)}>
          {list}
        </div>
      ) : (
        list
      )}
      {total > projects.length && (
        <p className="mt-4 mb-0 text-caption text-secondary">
          {t('proekty.vse-proekty.overflow-many.status', { shown: projects.length, total })}
        </p>
      )}
    </>
  )
}

// Снимок карты — отдельная часть приложения: она грузится, когда первая плитка подходит к экрану.
const ProjectMapPreview = lazy(() =>
  import('@/widgets/xpm-canvas').then((canvas) => ({ default: canvas.ProjectMapPreview })),
)

// Плитка подошла к экрану: карты проекта запрашиваются только для видимых плиток.
function useNear() {
  const frame = useRef<HTMLElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near) return
    const node = frame.current
    invariant(node, 'плитка проекта на странице')
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) setNear(true)
      },
      { rootMargin: '200px' },
    )
    seen.observe(node)
    return () => seen.disconnect()
  }, [near])
  return { frame, near }
}

// Последняя правленная карта — первой; карты без правок — за ними, в порядке бэкенда.
const byLastChange = (maps: readonly ProjectMap[]) =>
  maps.toSorted((a, b) => (b.lastChange?.at ?? '').localeCompare(a.lastChange?.at ?? ''))

// Плитка ведёт к картам проекта: имя растянуто на неё, ссылки карт и меню лежат над ним. Сверху вниз — имя и меню,
// описание до двух строк, снимок карты, правленной последней, до трёх карт ссылками и сведения у нижнего края.
// Карты и снимок — тем же запросом, что на экране карт проекта, когда плитка подходит к экрану.
function ProjectTile({ project, menu }: { project: ProjectSummary; menu: ReactNode }) {
  const title = useId()
  const { frame, near } = useNear()
  const empty = project.maps === 0
  const { data, isError } = useQuery({
    ...projectQueryOptions(project.slug),
    enabled: near && !empty,
  })
  const maps = data ? byLastChange(data.maps) : []
  const latest = maps[0]
  const total = data?.mapsTotal ?? project.maps ?? maps.length
  const facts = factsOf(project)
  return (
    <article
      ref={frame}
      aria-labelledby={title}
      className="group relative flex flex-col flex-1 min-w-0 overflow-hidden rounded-sheet border border-subtle bg-surface transition-colors hover:border-strong-hover active:bg-row-hover"
    >
      <div className="flex items-start gap-2 pt-5 pr-3 pl-5">
        <h2 id={title} className="m-0 flex-1 min-w-0 pt-1 text-section [overflow-wrap:anywhere]">
          <Link to="/projects/$project" params={{ project: project.slug }} className={STRETCHED}>
            {project.name}
          </Link>
        </h2>
        {menu && <div className={ABOVE}>{menu}</div>}
      </div>
      {/* Описание — до двух строк: сокращённое подсказка показывает целиком. */}
      {project.description !== undefined && (
        <p
          className={cn(ABOVE, 'm-0 mt-1 px-5 line-clamp-2 text-body text-secondary')}
          data-tip={project.description}
          data-tip-overflow=""
        >
          {project.description}
        </p>
      )}
      {!isError && (
        // Снимок — украшение, его рисунок чтец не читает; «Карт пока нет» на его месте — читает. Сетка растягивает
        // снимок на всё место: его холст вне потока и своей ширины не даёт.
        <div className="grid mt-4 w-full aspect-[3/2] max-h-[320px] overflow-hidden bg-sheet">
          {empty || (data && !latest) ? (
            <span className="place-self-center text-body text-secondary">
              {t('proekty.proekty-zakazchikov.no-maps.caption')}
            </span>
          ) : (
            latest && (
              <Suspense fallback={null}>
                <ProjectMapPreview
                  project={project.slug}
                  map={latest.slug}
                  version={latest.version}
                />
              </Suspense>
            )
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col items-start gap-3 pt-4 px-5 pb-5">
        {maps.length > 0 && (
          <ul
            aria-label={t('proekty.proekty-zakazchikov.maps-list.aria', { project: project.name })}
            className="flex flex-col gap-1 self-stretch m-0 p-0 list-none"
          >
            {maps.slice(0, LINKS).map((map) => (
              <li key={map.slug} className="flex min-w-0">
                <TextLink
                  to="/projects/$project/maps/$map"
                  params={{ project: project.slug, map: map.slug }}
                  className={cn(ABOVE, 'min-w-0 truncate')}
                >
                  {map.name}
                </TextLink>
              </li>
            ))}
          </ul>
        )}
        {maps.length > LINKS && (
          <TextLink to="/projects/$project" params={{ project: project.slug }} className={ABOVE}>
            {t('proekty.proekty-zakazchikov.more-maps.link', { count: total })}
          </TextLink>
        )}
        {facts !== '' && <p className="m-0 mt-auto text-caption text-secondary">{facts}</p>}
      </div>
    </article>
  )
}
