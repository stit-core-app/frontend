import { createFileRoute, Link } from '@tanstack/react-router'
import { useId } from 'react'
import { z } from 'zod'
import { type ProjectSummary, projectsQueryOptions } from '@/entities/project'
import { t } from '@/shared/i18n'
import { changeDay, cn } from '@/shared/lib'
import { EmptyState } from '@/shared/ui/empty-state'
import { TextLink } from '@/shared/ui/link'
import { Tabs, tabId } from '@/shared/ui/tabs'

// Фокус строки — кольцом внутрь: соседние строки стоят в 4 px и кольцо снаружи легло бы на них.
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

// Вкладка — в адресе: архив открывается ссылкой; без параметра — «В работе».
const ProjectsSearch = z.object({
  tab: z.literal('archived').optional().catch(undefined),
})

type Tab = 'active' | 'archived'

export const Route = createFileRoute('/_cabinet/')({
  validateSearch: ProjectsSearch,
  staticData: {
    loading: {
      title: 'proekty.vse-proekty.loading.title',
      status: 'proekty.vse-proekty.loading-initial.status',
      failed: {
        message: 'proekty.vse-proekty.error-load.inline-message',
        retry: 'proekty.vse-proekty.retry.action',
      },
    },
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQueryOptions()),
  component: ProjectsPage,
})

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
  const { projects, total } = Route.useLoaderData()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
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
            <ProjectRow key={project.id} project={project} />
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
function ProjectRow({ project }: { project: ProjectSummary }) {
  const facts = factsOf(project)
  return (
    <li>
      <Link
        to="/projects/$project"
        params={{ project: project.slug }}
        className={cn(
          'flex flex-col justify-center gap-0.5 min-h-row-list py-3 px-4 rounded-sheet text-primary no-underline transition-colors hover:bg-row-hover active:bg-control-active active:transition-none',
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
    </li>
  )
}
