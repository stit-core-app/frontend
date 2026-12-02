import { Link } from '@tanstack/react-router'
import { useSaveStatus, writtenTime } from '@/entities/change'
import { MapStatus, type Project, type ProjectMap } from '@/entities/project'
import { t } from '@/shared/i18n'
import { cn, useMenu } from '@/shared/lib'
import { CheckIcon, ChevronIcon } from './icons'
import { menuRow, menuSheet } from './menu-classes'

const METHODS = [
  { code: 'КПО', name: 'Карта процесса-опыта', ready: true },
  { code: 'КРИ', name: 'Карта реализации историй', ready: false },
  { code: 'КГ', name: 'Карта гипотез', ready: false },
  { code: 'SWOT', name: 'LinkedSWOT', ready: false },
] as const

const [CURRENT] = METHODS

function MethodSwitcher() {
  const { open, boxRef, buttonRef, toggle, close, openOnArrow } = useMenu()
  return (
    <div ref={boxRef} className="relative flex-none">
      <button
        ref={buttonRef}
        type="button"
        title={CURRENT.name}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={openOnArrow}
        className="flex items-center justify-center w-10 h-control rounded-control border border-emphasis text-caption-strong cursor-pointer hover:bg-control-hover active:bg-control-active aria-expanded:bg-control-active"
      >
        <span className="sr-only">Метод: </span>
        {CURRENT.code}
        <span className="sr-only"> {CURRENT.name}</span>
      </button>
      {open && (
        <div role="menu" aria-label="Метод" className={cn(menuSheet, 'top-full left-0 mt-1')}>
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
                onClick={method.ready ? close : undefined}
                className={cn(menuRow, 'text-left aria-disabled:text-secondary')}
              >
                <span className="flex-none w-4">{current && <CheckIcon />}</span>
                <span className="flex-none w-10 text-caption-strong">{method.code}</span>{' '}
                <span className="flex-1">{method.name}</span>{' '}
                {!method.ready && <span className="text-caption">скоро</span>}
              </button>
            )
          })}
        </div>
      )}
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
        className="flex items-center gap-2 max-w-full h-control px-2 rounded-control whitespace-nowrap cursor-pointer hover:bg-control-hover active:bg-control-active aria-expanded:bg-control-active"
      >
        <span className="sr-only">{map ? 'Карта: ' : 'Проект: '}</span>
        <span className="min-w-0 truncate text-body-strong">{map?.name ?? project.name}</span>
        {map && (
          <span className="text-caption text-secondary">
            <span className="sr-only">, </span>
            <MapStatus {...map} />
          </span>
        )}
        <ChevronIcon />
      </button>
      {open && (
        // Ссылки, а не пункты меню: это навигация. Стрелки по ним ходят так же.
        <nav
          id="app-maps"
          aria-labelledby="app-maps-project"
          className={cn(menuSheet, 'top-full left-0 mt-1 min-w-popover max-w-menu-max')}
        >
          <div
            id="app-maps-project"
            className="px-2 py-1 text-caption-strong text-secondary truncate"
          >
            {project.name}
          </div>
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
                <span className="text-caption text-secondary">
                  <span className="sr-only">, </span>
                  <MapStatus {...item} />
                </span>
              </Link>
            )
          })}
          <span aria-hidden="true" className="flex-none h-px my-1 bg-divider" />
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
        </nav>
      )}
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
  return (
    <header className="relative z-app-bar col-span-2 flex items-center gap-6 h-topbar pl-1 pr-4">
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <MethodSwitcher />
        {project && <MapSwitcher project={project} map={map} />}
      </div>
      {/* Ширина слота постоянна: смена «Правка записывается» и «Записано в 10:42» шапку не двигает. */}
      <div className="flex flex-none justify-end w-save-slot text-caption whitespace-nowrap">
        <SaveStatus />
      </div>
    </header>
  )
}
