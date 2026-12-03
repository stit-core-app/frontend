import { useSuspenseQuery } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi, Link } from '@tanstack/react-router'
import { type ReactNode, useId } from 'react'
import { type ProjectSummary, projectsQueryOptions } from '@/entities/project'
import { ProjectMenu, useProjectArchive } from '@/features/archive-project'
import { t } from '@/shared/i18n'
import { changeDay, cn } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { TextLink } from '@/shared/ui/link'
import { Tabs, tabId } from '@/shared/ui/tabs'

const route = getRouteApi('/_cabinet/')

export const Route = createLazyFileRoute('/_cabinet/')({
  component: ProjectsPage,
})

// Фокус строки — кольцом внутрь: соседние строки стоят в 4 px и кольцо снаружи легло бы на них.
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

type Tab = 'active' | 'archived'

// Сведения строки — части через «·», как в реестре: число карт в работе, последняя правка и неразобранные правки.
// Чего бэкенд не прислал, той части нет; неразобранных нет — нет и части.
function factsOf({ maps, lastChange, pending }: ProjectSummary): string {
  const parts: string[] = []
  if (maps !== undefined) {
    parts.push(
      maps > 0
        ? t('proekty.proekty-zakazchikov.maps.caption', { count: maps })
        : t('proekty.proekty-zakazchikov.no-maps.caption'),
    )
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

  const list = (
    <>
      {shown.length > 0 && (
        <ul className="flex flex-col gap-1 max-w-text-max mt-6 mb-0 p-0 list-none">
          {shown.map((project) => (
            <ProjectRow
              key={project.id}
              project={project}
              menu={
                !project.builtin && (
                  <ProjectMenu project={project} onPick={(op) => void archive.run(project, op)} />
                )
              }
            />
          ))}
        </ul>
      )}
      {customers.length === 0 && (
        <EmptyState
          action={<TextLink to="/learning">{t('proekty.vse-proekty.to-learning.link')}</TextLink>}
        >
          {t('proekty.vse-proekty.empty-first-run.empty')}
        </EmptyState>
      )}
    </>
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

// Строка ведёт к картам проекта: имя, описание одной строкой и сведения; служебного адреса в ней нет.
// У проекта заказчика справа — меню архива: встроенные в архив не уходят.
function ProjectRow({ project, menu }: { project: ProjectSummary; menu: ReactNode }) {
  const facts = factsOf(project)
  return (
    <li className="flex items-center gap-1">
      <Link
        to="/projects/$project"
        params={{ project: project.slug }}
        className={cn(
          'flex flex-1 min-w-0 flex-col justify-center gap-0.5 min-h-row-list py-3 px-4 rounded-sheet text-primary no-underline transition-colors hover:bg-row-hover active:bg-control-active active:transition-none',
          INSIDE,
        )}
      >
        <span className="text-body-strong">{project.name}</span>
        {/* Описание — одной строкой: сокращённое многоточием подсказка показывает целиком. */}
        {project.description !== undefined && (
          <span
            className="truncate text-body text-primary"
            data-tip={project.description}
            data-tip-overflow=""
          >
            {project.description}
          </span>
        )}
        {facts !== '' && <span className="text-caption text-secondary">{facts}</span>}
      </Link>
      {menu}
    </li>
  )
}
