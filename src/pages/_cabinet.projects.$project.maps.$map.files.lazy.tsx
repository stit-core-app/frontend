import { useQuery } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  aboutOf,
  type FilePlace,
  FileText,
  FileTree,
  type FileView,
  FOLDER_EMPTY,
  FOLDER_LABEL,
  firstView,
  folderPath,
  fullPath,
  looksAsMap,
  type MapFile,
  type MapFileGroup,
  type MapFiles,
  mapFileQueryOptions,
  mapFilesQueryOptions,
  sizeOf,
  viewLabel,
  writerOf,
  writtenState,
} from '@/entities/map-file'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { CheckIcon, Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { TextLink } from '@/shared/ui/link'
import { Skeleton } from '@/shared/ui/skeleton'
import { Spinner } from '@/shared/ui/spinner'
import { MapCanvas, type MapSelection } from '@/widgets/xpm-canvas'

const projectRoute = getRouteApi('/_cabinet/projects/$project')
const mapRoute = getRouteApi('/_cabinet/projects/$project/maps/$map')

export const Route = createLazyFileRoute('/_cabinet/projects/$project/maps/$map/files')({
  component: MapFilesPage,
})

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
function rethrowExpired(error: Error | null) {
  if (error instanceof ApiError && error.status === 401) throw error
}

const COPIED_MS = 2000

// Сначала открыта сама карта.
const START: FilePlace = { folder: 'map', file: 'map.yaml' }

function MapFilesPage() {
  const project = projectRoute.useLoaderData()
  const { slug, name } = mapRoute.useLoaderData()
  const files = useQuery(mapFilesQueryOptions(project.id, slug))
  const [place, setPlace] = useState<FilePlace>(START)
  rethrowExpired(files.error)

  if (files.data === undefined && notFound(files.error)) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="m-0 text-title-lg">{t('fajly.fajly-karty.not-found.title')}</h1>
        <p className="m-0 text-secondary">{t('fajly.fajly-karty.not-found.body')}</p>
        <TextLink to="/projects/$project" params={{ project: project.slug }}>
          {t('fajly.fajly-karty.not-found-to-maps.link')}
        </TextLink>
      </div>
    )
  }

  const title = t('fajly.fajly-karty.title.title', { map: name })
  return (
    <div className="@container flex flex-col gap-4 h-full min-h-0">
      <div className="flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-4">
        <h1 className="m-0 min-w-0 text-title-lg">{title}</h1>
        {files.data !== undefined && files.isFetching && (
          <Spinner label={t('fajly.fajly-karty.loading-refresh.status')} />
        )}
      </div>
      {files.data !== undefined ? (
        <Explorer
          files={files.data}
          fetchedAt={files.dataUpdatedAt}
          project={{ id: project.id, slug: project.slug }}
          mapName={name}
          place={place}
          onPlace={setPlace}
        />
      ) : files.error ? (
        <div className="max-w-text-max">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>
              {t('fajly.fajly-karty.error-load.inline-message', { reason: reasonOf(files.error) })}
            </p>
            <div className="mt-3">
              <Button onClick={() => void files.refetch()}>
                {t('fajly.fajly-karty.retry.action')}
              </Button>
            </div>
          </Alert>
        </div>
      ) : (
        <Skeleton label={t('fajly.fajly-karty.loading-initial.status')} />
      )}
    </div>
  )
}

interface ExplorerProps {
  files: MapFiles
  fetchedAt: number
  project: { id: string; slug: string }
  mapName: string
  place: FilePlace
  onPlace: (place: FilePlace) => void
}

// Проводник: слева дерево папок карты, справа просмотр выбранного файла; каждая колонка прокручивается сама. Просмотр
// прокручивается целиком, его шапка стоит сверху: в прокрутке есть кнопки, и с клавиатуры её листают от них.
function Explorer({ files, fetchedAt, project, mapName, place, onPlace }: ExplorerProps) {
  const group = files.groups.find(({ id }) => id === place.folder)
  const file = group?.files.find(({ name, exists }) => exists && name === place.file)
  const stale = files.sync === 'changed' || files.sync === 'missing'
  const folder =
    files.files_write === 'closed'
      ? t('fajly.fajly-karty.read-only-folder.inline-message')
      : files.files_write === 'unavailable'
        ? t('fajly.fajly-karty.folder-unavailable.inline-message')
        : null
  return (
    <>
      {folder !== null && (
        <div className="flex-none max-w-text-max">
          <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
            <p>{folder}</p>
          </Alert>
        </div>
      )}
      {stale && (
        <div className="flex-none max-w-text-max">
          <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
            <p>{t('fajly.fajly-karty.files-changed.inline-message')}</p>
            <p>
              <TextLink
                to="/projects/$project/maps/$map/version"
                params={{ project: project.slug, map: files.map }}
              >
                {t('fajly.fajly-karty.files-changed-version.link')}
              </TextLink>
            </p>
          </Alert>
        </div>
      )}
      <div className="grid flex-1 min-h-0 grid-cols-[fit-content(248px)_minmax(0,1fr)] @min-[1160px]:grid-cols-[fit-content(280px)_minmax(0,1fr)] @min-[1700px]:grid-cols-[fit-content(320px)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-sheet border border-sheet">
        <section className="flex flex-col min-w-46 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto overscroll-contain p-2">
            <FileTree groups={files.groups} place={place} onPlace={onPlace} />
          </div>
        </section>
        <section
          aria-label={t('fajly.provodnik-karty.preview.aria')}
          className="@container flex flex-col min-w-0 min-h-0 overflow-auto overscroll-contain border-l border-sheet"
        >
          {file ? (
            <FilePreview
              key={file.name}
              file={file}
              now={new Date(fetchedAt)}
              root={files.root}
              project={project}
              map={files.map}
              mapName={mapName}
            />
          ) : (
            <FolderPreview group={group} root={files.root} />
          )}
        </section>
      </div>
    </>
  )
}

// Сведения: в широком просмотре — строкой, в узком — по два в ряд, путь — в широкой колонке.
const DETAILS =
  'grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 m-0 @min-[760px]:grid-cols-[repeat(4,max-content)] @min-[760px]:gap-x-6'
const TERM = 'm-0 text-caption text-secondary'
const VALUE = 'm-0 min-h-10 @min-[760px]:min-h-5 [overflow-wrap:anywhere]'

// Папка без выбранного файла: её имя, путь и что в ней.
function FolderPreview({
  group,
  root,
}: {
  group: MapFileGroup | undefined
  root: string | undefined
}) {
  const path = group && folderPath(group)
  const empty = group !== undefined && !group.files.some(({ exists }) => exists)
  return (
    <>
      {group && (
        <div className="flex flex-none flex-col gap-2 px-6 py-3 border-b border-subtle">
          <h2 className="m-0 py-1 text-section [overflow-wrap:anywhere]">
            {t(FOLDER_LABEL[group.id])}
          </h2>
          {path && (
            <dl className={DETAILS}>
              <div>
                <dt className={TERM}>{t('fajly.provodnik-karty.place.label')}</dt>
                <dd className={VALUE}>
                  <CopyPath path={path} root={root} />
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}
      <div className="flex flex-1 min-h-0 items-center justify-center p-6">
        <EmptyState>
          {empty ? t(FOLDER_EMPTY[group.id]) : t('fajly.provodnik-karty.preview-empty.empty')}
        </EmptyState>
      </div>
    </>
  )
}

interface FilePreviewProps {
  file: MapFile
  now: Date
  root: string | undefined
  project: { id: string; slug: string }
  map: string
  mapName: string
}

function FilePreview({ file, now, root, project, map, mapName }: FilePreviewProps) {
  const [view, setView] = useState<FileView>(() => firstView(file.name))
  const about = aboutOf(file.name)
  const shown = looksAsMap(file.name) ? view : 'file'
  return (
    <>
      <div className="sticky top-0 z-raised flex flex-none flex-col gap-2 px-6 py-3 border-b border-subtle bg-sheet">
        <div className="flex flex-wrap items-start gap-2">
          <h2 className="flex-[1_1_120px] min-w-0 m-0 py-1 text-section [overflow-wrap:anywhere]">
            {file.name}
          </h2>
          {looksAsMap(file.name) && <ViewSwitch name={file.name} view={view} onView={setView} />}
        </div>
        {about && <p className="m-0 text-secondary">{t(about)}</p>}
        <dl className={DETAILS}>
          <div>
            <dt className={TERM}>{t('fajly.provodnik-karty.place.label')}</dt>
            <dd className={VALUE}>
              <CopyPath path={file.path} root={root} />
            </dd>
          </div>
          <div>
            <dt className={TERM}>{t('fajly.provodnik-karty.written.label')}</dt>
            <dd className={VALUE}>{writtenState(file, now)}</dd>
          </div>
          <div>
            <dt className={TERM}>{t('fajly.provodnik-karty.written-by.label')}</dt>
            <dd className={VALUE}>{t(writerOf(file))}</dd>
          </div>
          <div>
            <dt className={TERM}>{t('fajly.provodnik-karty.size.label')}</dt>
            <dd className={VALUE}>{sizeOf(file.size)}</dd>
          </div>
        </dl>
      </div>
      {shown === 'look' ? (
        <MapLook project={project.slug} map={map} name={mapName} />
      ) : (
        <FileBody project={project.id} map={map} file={file} />
      )}
    </>
  )
}

function ViewSwitch({
  name,
  view,
  onView,
}: {
  name: string
  view: FileView
  onView: (view: FileView) => void
}) {
  return (
    <fieldset
      aria-label={t('fajly.provodnik-karty.view.aria')}
      className="inline-grid flex-none grid-flow-col auto-cols-fr gap-0.5 h-control min-w-0 m-0 p-0.5 border-0 rounded-control bg-sheet-hover"
    >
      {(['look', 'file'] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={view === option}
          onClick={() => onView(option)}
          className={cn(
            'inline-flex items-center justify-center px-3 rounded-tag border whitespace-nowrap cursor-pointer transition-colors',
            view === option
              ? 'border-emphasis bg-sheet text-primary font-semibold'
              : 'border-transparent text-secondary hover:text-primary hover:bg-sheet-active',
          )}
        >
          {viewLabel(name, option)}
        </button>
      ))}
    </fieldset>
  )
}

// Карта — из базы, как на холсте: её двигают и увеличивают здесь же.
function MapLook({ project, map, name }: { project: string; map: string; name: string }) {
  const { data, error, refetch } = useQuery(xpmMapQueryOptions(project, map))
  const [selected, setSelected] = useState<MapSelection | null>(null)
  rethrowExpired(error)
  if (data) {
    return (
      <div className="relative flex-1 min-h-0">
        <div className="absolute inset-0">
          <MapCanvas
            name={t('fajly.provodnik-karty.map-picture.aria', { map: name })}
            slug={map}
            map={data.content}
            selected={selected}
            onSelect={setSelected}
            withDetails
          />
        </div>
      </div>
    )
  }
  return <ViewState error={error} onRetry={() => void refetch()} />
}

interface FileBodyProps {
  project: string
  map: string
  file: MapFile
}

// Файл, который кабинет не показывает, не запрашивается: дерево уже сказало, что текстом его не открыть.
function FileBody(props: FileBodyProps) {
  return props.file.state === 'unreadable' ? <Unreadable /> : <FileContent {...props} />
}

const unreadable = (error: Error | null) =>
  error instanceof ApiError && error.code === 'EXCHANGE_UNREADABLE_FILE'

function FileContent({ project, map, file }: FileBodyProps) {
  const { data, error, refetch } = useQuery(mapFileQueryOptions(project, map, file.name))
  rethrowExpired(error)
  if (unreadable(error)) return <Unreadable />
  if (data) {
    return (
      <section aria-label={file.name} className="flex-none">
        <FileText text={data.text} as={file.name.endsWith('.md') ? 'markdown' : 'code'} />
      </section>
    )
  }
  return <ViewState error={error} onRetry={() => void refetch()} />
}

// Повтор тут не поможет: файл не текстовый, слишком большой или закрыт для чтения — и сам он на месте.
function Unreadable() {
  return (
    <div className="flex-1 min-h-0 p-6">
      <div className="max-w-text-max">
        <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
          <p>{t('fajly.provodnik-karty.file-unreadable.inline-message')}</p>
        </Alert>
      </div>
    </div>
  )
}

// Просмотр ждёт или не открылся: дерево и сведения остаются на месте.
function ViewState({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return (
    <div className="flex-1 min-h-0 p-6">
      {error ? (
        <div className="max-w-text-max">
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>
              {t('fajly.provodnik-karty.file-error.inline-message', { reason: reasonOf(error) })}
            </p>
            <div className="mt-3">
              <Button onClick={onRetry}>{t('fajly.provodnik-karty.file-retry.action')}</Button>
            </div>
          </Alert>
        </div>
      ) : (
        <Spinner label={t('fajly.provodnik-karty.file-loading.status')} />
      )}
    </div>
  )
}

const COPY = (
  <>
    <path d="M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667z" />
    <path d="M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1" />
  </>
)

// Путь от корня стратегии и кнопка: в буфер обмена уходит полный путь. «Скопировано» — около двух секунд; браузер не дал
// скопировать — сообщение и сам полный путь, его выделяют и копируют сами.
function CopyPath({ path, root }: { path: string; root: string | undefined }) {
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const full = fullPath(root, path)

  const copy = async () => {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(full)
      setCopied('done')
      timer.current = window.setTimeout(() => setCopied(null), COPIED_MS)
    } catch {
      setCopied('failed')
    }
  }

  return (
    <span className="flex flex-col gap-1 min-w-0">
      <span className="inline-flex items-start gap-1 max-w-full">
        <span className="min-w-0 [overflow-wrap:anywhere]">{path}</span>
        <span className="relative inline-flex flex-none items-center -my-0.5">
          <IconButton
            size="sm"
            label={t('fajly.provodnik-karty.copy-path.tooltip')}
            onClick={() => void copy()}
          >
            {copied === 'done' ? <CheckIcon /> : <Icon size="sm">{COPY}</Icon>}
          </IconButton>
          <span
            role="status"
            className="absolute right-0 bottom-[calc(100%+2px)] whitespace-nowrap pointer-events-none text-caption text-secondary"
          >
            {copied === 'done' && t('fajly.provodnik-karty.copy-path.status')}
          </span>
        </span>
      </span>
      {copied === 'failed' && (
        <span role="alert" className="flex flex-col gap-1">
          <span>{t('fajly.provodnik-karty.copy-path.inline-message')}</span>
          <span className="select-all text-secondary [overflow-wrap:anywhere]">{full}</span>
        </span>
      )}
    </span>
  )
}
