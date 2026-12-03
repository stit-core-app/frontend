import { Link, useMatches } from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import { useSaveStatus, writtenTime } from '@/entities/change'
import { MapStatus, type Project, type ProjectMap } from '@/entities/project'
import { type TextKey, t } from '@/shared/i18n'
import { cn, useMenu } from '@/shared/lib'
import { CheckIcon, ChevronIcon } from '@/shared/ui/icon'
import { Menu, MenuGroupLabel, MenuSeparator, menuRow } from '@/shared/ui/menu'

// Строка записи файлов нужна только на «Файлах»: её сущность приходит с листом файлов, а не со стартом кабинета.
const FilesWrittenStatus = lazy(() =>
  import('@/entities/map-file').then((module) => ({ default: module.FilesWrittenStatus })),
)

interface Method {
  code: TextKey
  name: TextKey
  ready: boolean
}

const METHODS: readonly [Method, ...Method[]] = [
  { code: 'app.metody.kpo-code.action', name: 'app.metody.kpo-name.action', ready: true },
  { code: 'app.metody.kri-code.action', name: 'app.metody.kri-name.action', ready: false },
  { code: 'app.metody.kg-code.action', name: 'app.metody.kg-name.action', ready: false },
  { code: 'app.metody.swot-code.action', name: 'app.metody.swot-name.action', ready: false },
]

const [CURRENT] = METHODS

function MethodSwitcher() {
  const { open, boxRef, buttonRef, toggle, close, openOnArrow } = useMenu()
  return (
    <div ref={boxRef} className="relative flex-none">
      <button
        ref={buttonRef}
        type="button"
        data-tip={t(CURRENT.name)}
        data-tip-place="right"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={openOnArrow}
        className="flex items-center justify-center w-10 h-control rounded-control border border-emphasis text-caption-strong cursor-pointer hover:bg-control-hover active:bg-control-active aria-expanded:bg-control-active"
      >
        <span className="sr-only">{t('app.metody.label.aria')} </span>
        {t(CURRENT.code)}
        <span className="sr-only"> {t(CURRENT.name)}</span>
      </button>
      <Menu open={open} placement="below" aria-label="Метод">
        {METHODS.map((method) => {
          const current = method.code === CURRENT.code
          return (
            <button
              key={method.code}
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              data-row={current ? 'now' : ''}
              aria-checked={current}
              aria-disabled={!method.ready}
              // Неготовый метод недоступен: причину показывают наведение и нажатие.
              {...(method.ready
                ? {}
                : { 'data-tip': t('app.metody.not-ready.tooltip'), 'data-tip-place': 'right' })}
              onClick={method.ready ? close : undefined}
              className={cn(menuRow, 'text-left aria-disabled:text-secondary')}
            >
              <span className="flex-none w-4">{current && <CheckIcon />}</span>
              <span className="flex-none w-10 text-caption-strong">{t(method.code)}</span>{' '}
              <span className="flex-1">{t(method.name)}</span>{' '}
              {!method.ready && (
                <span className="text-caption">{t('app.metody.not-ready.badge')}</span>
              )}
            </button>
          )
        })}
      </Menu>
    </div>
  )
}

function MapSwitcher({ project, map }: { project: Project; map: ProjectMap | undefined }) {
  const { open, boxRef, buttonRef, toggle, dismiss, openOnArrow } = useMenu()
  return (
    <div ref={boxRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="app-maps"
        onClick={toggle}
        onKeyDown={openOnArrow}
        // Имя, сокращённое многоточием, подсказка показывает целиком.
        data-tip={map?.name ?? project.name}
        data-tip-place="below"
        data-tip-overflow=""
        className="flex items-center gap-2 max-w-full h-control px-2 rounded-control whitespace-nowrap cursor-pointer hover:bg-control-hover active:bg-control-active aria-expanded:bg-control-active"
      >
        <span className="sr-only">
          {`${t(map ? 'app.shell.map-switch.aria' : 'app.shell.project-switch.aria')} `}
        </span>
        <span data-tip-clip="" className="min-w-0 truncate text-body-strong">
          {map?.name ?? project.name}
        </span>
        {/* Что карта устойчивая, говорит строка над холстом; после имени — только что карту нельзя править. */}
        {map?.readOnly && (
          <span className="text-caption text-secondary">
            <span className="sr-only">, </span>
            {t('app.shell.map-switch.read-only.status')}
          </span>
        )}
        <ChevronIcon />
      </button>
      {/* Ссылки, а не пункты меню: это навигация. Стрелки по ним ходят так же. */}
      <Menu
        open={open}
        placement="below"
        role="navigation"
        wide
        id="app-maps"
        aria-labelledby="app-maps-project"
      >
        <MenuGroupLabel id="app-maps-project">{project.name}</MenuGroupLabel>
        {project.maps.map((item) => {
          const current = item.slug === map?.slug
          return (
            <Link
              key={item.slug}
              to="/projects/$project/maps/$map"
              params={{ project: project.slug, map: item.slug }}
              data-row={current ? 'now' : ''}
              onClick={dismiss}
              className={menuRow}
            >
              <span className="flex-none w-4">{current && <CheckIcon />}</span>
              <span className="flex-1 min-w-0 truncate">{item.name}</span>
              <MapStatus {...item} />
            </Link>
          )
        })}
        <MenuSeparator />
        <Link
          to="/projects/$project"
          params={{ project: project.slug }}
          activeOptions={{ exact: true }}
          data-row={map ? '' : 'now'}
          onClick={dismiss}
          className={menuRow}
        >
          <span className="flex-none w-4">{!map && <CheckIcon />}</span>
          Все карты проекта
        </Link>
        <Link
          to="/"
          activeOptions={{ exact: true }}
          data-row=""
          onClick={dismiss}
          className={menuRow}
        >
          <span className="flex-none w-4" />
          Проекты
        </Link>
      </Menu>
    </div>
  )
}

function SaveStatus() {
  const status = useSaveStatus((state) => state.status)
  if (status.kind === 'idle') return null
  if (status.kind === 'failed') {
    return (
      <span role="alert" className="font-semibold">
        {t('karta.holst.not-written.status')}
      </span>
    )
  }
  return (
    <span role="status" className="flex items-center gap-2 text-secondary">
      {status.kind === 'saving' ? (
        <>
          <span
            aria-hidden="true"
            className="size-4 rounded-full border-2 border-subtle border-t-emphasis motion-safe:animate-spin"
          />
          {t('karta.holst.writing.status')}
        </>
      ) : (
        t('karta.holst.written.status', { time: writtenTime(status.at) })
      )}
    </span>
  )
}

interface AppHeaderProps {
  project: Project | undefined
  map: ProjectMap | undefined
}

export function AppHeader({ project, map }: AppHeaderProps) {
  // Раздел «Файлы» — по маршруту, как у оболочки: на месте строки правки — когда кабинет последний раз записал файлы
  // карты.
  const files = useMatches({
    select: (matches) =>
      matches.findLast((match) => match.staticData.section)?.staticData.section === 'files',
  })
  return (
    <header className="relative z-app-bar col-span-2 flex items-center gap-6 h-topbar pl-1 pr-4">
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <MethodSwitcher />
        {project && <MapSwitcher project={project} map={map} />}
      </div>
      {/* Ширина слота постоянна: смена «Правка записывается» и «Записано в 10:42» шапку не двигает. */}
      <div className="flex flex-none justify-end w-save-slot text-caption whitespace-nowrap">
        {files ? (
          project &&
          map && (
            <Suspense fallback={null}>
              <FilesWrittenStatus project={project.id} map={map.slug} />
            </Suspense>
          )
        ) : (
          <SaveStatus />
        )}
      </div>
    </header>
  )
}
