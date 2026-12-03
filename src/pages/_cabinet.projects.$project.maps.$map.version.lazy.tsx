import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi } from '@tanstack/react-router'
import { useId } from 'react'
import { type MapChanges, mapChangesQueryOptions } from '@/entities/change'
import { mapFindingsQueryOptions } from '@/entities/finding'
import { mapFilesQueryKey, mapFilesQueryOptions } from '@/entities/map-file'
import { refName, type XpmMap, xpmMapQueryKey, xpmMapQueryOptions } from '@/entities/xpm-map'
import { FilesChanged, loadPlanQueryKey } from '@/features/map-files-choice'
import { CheckFindings } from '@/features/map-review'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { TextLink } from '@/shared/ui/link'
import { Skeleton } from '@/shared/ui/skeleton'
import { Spinner } from '@/shared/ui/spinner'

const projectRoute = getRouteApi('/_cabinet/projects/$project')
const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/version')({
  component: MapVersionPage,
})

const SHEET = 'karta.versiya-i-vygruzka'
const PART = 'karta.versiya-karty'

// Причина словами — первая фраза ответа сервера, со строчной и без точки: она встаёт в середину сообщения.
function reasonOf(error: Error): string {
  const [first = ''] = (error instanceof ApiError ? (error.detail ?? '') : '')
    .trim()
    .split(/(?<=\.)\s/)
  const text = first.replace(/\.$/, '')
  if (text === '') return t('app.shell.reason-server-error.label')
  return text.charAt(0).toLowerCase() + text.slice(1)
}

const notFound = (error: Error | null) => error instanceof ApiError && error.status === 404

// Сеанс кончился — «Повторить» не поможет: экран ошибки кабинета ведёт на вход и обратно.
function rethrowExpired(...errors: (Error | null)[]) {
  const expired = errors.find((error) => error instanceof ApiError && error.status === 401)
  if (expired) throw expired
}

// Лист версии карты: фиксации в кабинете пока нет, версию ещё не фиксировали. Файлы карты изменили в обход кабинета —
// разница и выбор; ниже — правки вне версии и проверка карты.
function MapVersionPage() {
  const project = projectRoute.useLoaderData()
  const { slug, name } = mapRoute.useLoaderData()
  const client = useQueryClient()
  const map = useQuery(xpmMapQueryOptions(project.slug, slug))
  const files = useQuery(mapFilesQueryOptions(project.id, slug))
  const changes = useQuery(mapChangesQueryOptions(project.slug, slug))
  const findings = useQuery(mapFindingsQueryOptions(project.slug, slug))
  const titleId = useId()
  rethrowExpired(map.error, files.error, changes.error, findings.error)

  if (map.data === undefined && notFound(map.error)) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="m-0 text-title-lg">{t(`${SHEET}.not-found.title`)}</h1>
        <p className="m-0 text-secondary">{t(`${SHEET}.not-found.body`)}</p>
        <TextLink to="/projects/$project" params={{ project: project.slug }}>
          {t(`${SHEET}.not-found-to-maps.link`)}
        </TextLink>
      </div>
    )
  }

  const error = map.error ?? files.error ?? changes.error
  const ready = map.data !== undefined && files.data !== undefined && changes.data !== undefined
  // Файлы и кабинет сошлись снова: перечитать карту с её правками, файлы и показ загрузки.
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: xpmMapQueryKey(project.slug, slug) }),
      client.invalidateQueries({ queryKey: mapFilesQueryKey(project.id, slug) }),
      client.invalidateQueries({ queryKey: loadPlanQueryKey(project.id, slug) }),
    ])
  const fetching = map.isFetching || files.isFetching || changes.isFetching

  return (
    <div className="flex flex-col gap-6 h-full min-h-0 overflow-auto">
      <div className="flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="m-0 min-w-0 text-title-lg">{t(`${SHEET}.title.title`, { map: name })}</h1>
        <div className="flex items-center gap-4">
          {ready && fetching && <Spinner label={t(`${SHEET}.loading-refresh.status`)} />}
          <TextLink to="/projects/$project/maps/$map" params={{ project: project.slug, map: slug }}>
            {t(`${SHEET}.to-map.link`)}
          </TextLink>
        </div>
      </div>
      {ready ? (
        <>
          <section aria-labelledby={titleId} className="flex flex-col gap-1">
            <h2 id={titleId} className="m-0 text-title">
              {t(`${PART}.title.section-title`)}
            </h2>
            <p className="m-0 text-secondary">{t(`${PART}.no-version.caption`)}</p>
          </section>
          {(files.data.sync === 'changed' || files.data.sync === 'missing') && (
            <FilesChanged
              project={project.id}
              map={slug}
              content={map.data.content}
              editable={map.data.folder.access === 'editable'}
              onDone={refresh}
            />
          )}
          {/* Пока версий нет, раздел без правок не показывают: сравнивать не с чем. */}
          {changes.data.changes.length > 0 && (
            <Changes
              count={changes.data.counts.matched}
              rows={changes.data.changes}
              content={map.data.content}
            />
          )}
          <CheckFindings findings={findings} content={map.data.content} />
        </>
      ) : error ? (
        <div className="max-w-text-max">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{t(`${SHEET}.error-load.inline-message`, { reason: reasonOf(error) })}</p>
            <div className="mt-3">
              <Button onClick={() => void refresh()}>{t(`${SHEET}.retry.action`)}</Button>
            </div>
          </Alert>
        </div>
      ) : (
        <Skeleton label={t(`${SHEET}.loading-initial.status`)} />
      )}
    </div>
  )
}

type MapChangeRow = MapChanges['changes'][number]

// Где правка: элементы её словами, каждый один раз.
const whereOf = (content: XpmMap, row: MapChangeRow) =>
  [...new Set(row.items.map(({ ref }) => refName(content, ref)))].join(', ')

const WHEN = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})

// Когда записана правка — по часам человека; время не разобрать — как его прислал сервер.
function whenOf(at: string): string {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? at : WHEN.format(date)
}

function Changes({
  count,
  rows,
  content,
}: {
  count: number
  rows: readonly MapChangeRow[]
  content: XpmMap
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 max-w-text-max">
      <h2 id={titleId} className="m-0 text-title">
        {t(`${PART}.changes.section-title`, { count })}
      </h2>
      <ul className="flex flex-col gap-2 m-0 p-0 list-none max-h-80 overflow-auto">
        {rows.map((row) => (
          <li key={row.n} className="flex flex-col gap-1 p-3 rounded-control border border-subtle">
            <span className="text-body-strong">{whereOf(content, row)}</span>
            <span className="text-caption text-secondary">
              {row.by} · {whenOf(row.at)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
