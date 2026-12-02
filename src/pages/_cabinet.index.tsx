import { createFileRoute, Link } from '@tanstack/react-router'
import { projectsQueryOptions } from '@/entities/project'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { EmptyState } from '@/shared/ui/empty-state'
import { TextLink } from '@/shared/ui/link'

// Фокус строки — кольцом внутрь: соседние строки стоят в 4 px и кольцо снаружи легло бы на них.
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

export const Route = createFileRoute('/_cabinet/')({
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

// Список — как его отдал бэкенд: встроенный учебный проект первым, за ним проекты заказчиков. Пустота — о проектах
// заказчиков: учебный проект есть всегда, а подключает проекты агент.
function ProjectsPage() {
  const { projects, total } = Route.useLoaderData()
  const active = projects.filter(({ archived }) => !archived)
  const customers = projects.filter(({ builtin }) => !builtin)

  return (
    <>
      <h1 className="m-0 text-title-lg">{t('proekty.proekty-zakazchikov.title.title')}</h1>
      {active.length > 0 && (
        <ul className="flex flex-col gap-1 max-w-text-max mt-6 mb-0 p-0 list-none">
          {active.map(({ id, slug, name, builtin }) => (
            <li key={id}>
              <Link
                to="/projects/$project"
                params={{ project: slug }}
                className={cn(
                  'flex flex-col justify-center gap-1 min-h-row-list py-3 px-4 rounded-control text-primary no-underline transition-colors hover:bg-row-hover active:bg-control-active active:transition-none',
                  INSIDE,
                )}
              >
                <span className="text-body-strong">
                  {builtin ? t('proekty.proekty-zakazchikov.builtin-project.label') : name}
                </span>
                <span className="text-caption text-secondary">{slug}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {customers.length === 0 ? (
        <EmptyState
          action={<TextLink to="/learning">{t('proekty.vse-proekty.to-learning.link')}</TextLink>}
        >
          {t('proekty.vse-proekty.empty-first-run.empty')}
        </EmptyState>
      ) : customers.every(({ archived }) => archived) ? (
        <EmptyState>{t('proekty.vse-proekty.no-active.empty')}</EmptyState>
      ) : null}
      {total > projects.length && (
        <p className="mt-4 mb-0 text-caption text-secondary">
          {t('proekty.vse-proekty.overflow-many.status', { shown: projects.length, total })}
        </p>
      )}
    </>
  )
}
