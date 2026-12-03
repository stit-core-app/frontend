import { createLink, linkOptions, useNavigate } from '@tanstack/react-router'
import { type ComponentProps, lazy, type ReactNode, Suspense, useRef, useState } from 'react'
import { useLogoutMutation } from '@/entities/session'
import { t } from '@/shared/i18n'
import { cn, useMenu } from '@/shared/lib'
import { IconButton } from '@/shared/ui/icon-button'
import { menuRow } from '@/shared/ui/menu'
import { floating } from '@/shared/ui/popover'
import { type Place, placeOf } from '../lib/place'
import { type NavMotion, useNavMotion } from '../lib/use-nav-motion'
import type { Section } from '../model/route-data'
import { useShellStore } from '../model/store'
import { FilesIcon, HelpIcon, MapIcon, PanelIcon, ProfileIcon } from './icons'

const navRow =
  'relative flex items-center gap-3 w-full h-row-nav px-2.5 rounded-control text-body text-primary no-underline text-left whitespace-nowrap cursor-pointer hover:bg-surface active:bg-row-hover aria-expanded:bg-control-active'

// Текущий раздел отмечен не только цветом: полоса у края и вес.
const navCurrent =
  'aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:before:absolute aria-[current=page]:before:-left-1 aria-[current=page]:before:inset-y-2 aria-[current=page]:before:w-0.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-emphasis'

function mapLink(place: Place) {
  switch (place.kind) {
    case 'map':
      return linkOptions({
        to: '/projects/$project/maps/$map',
        params: { project: place.project, map: place.map },
      })
    case 'project':
      return linkOptions({ to: '/projects/$project', params: { project: place.project } })
    case 'projects':
      return linkOptions({ to: '/' })
  }
}

function filesLink(place: Place) {
  if (place.kind !== 'map') return mapLink(place)
  return linkOptions({
    to: '/projects/$project/maps/$map/files',
    params: { project: place.project, map: place.map },
  })
}

// Подпись — словом у развёрнутой панели, у полоски — именем и подсказкой справа.
function named(wide: boolean, label: string) {
  return wide ? {} : { 'aria-label': label, 'data-tip': label, 'data-tip-place': 'right' }
}

// Подпись есть, пока панель широкая или идёт к широкой: на ходу она открывается вместе с шириной строки и гаснет или
// проявляется (fade ДС). Прозрачность — не движение: и при reduced-motion то же время.
function Caption({ motion, text }: { motion: NavMotion; text: string }) {
  if (!motion.wide && !motion.laid) return null
  return (
    <span
      className={cn(
        'min-w-0 overflow-hidden [transition:opacity_var(--motion-transition-fade)]',
        motion.wide ? motion.moving && 'starting:opacity-0' : 'opacity-0',
      )}
    >
      {text}
    </span>
  )
}

interface NavAnchorProps extends ComponentProps<'a'> {
  motion: NavMotion
  label: string
  icon: ReactNode
  current?: boolean
}

// Текущий раздел объявляет экран. Роутер отметил бы ссылку по адресу: «Карта», которая ведёт к списку проектов,
// стала бы текущей на нём самом.
const NavLink = createLink(
  ({ motion, label, icon, current = false, ...anchor }: NavAnchorProps) => (
    <a
      {...anchor}
      {...named(motion.wide, label)}
      aria-current={current ? 'page' : undefined}
      className={cn(navRow, navCurrent)}
    >
      {icon}
      <Caption motion={motion} text={label} />
    </a>
  ),
)

// Окно подписи грузится, когда его открыли: начальной загрузке оно не нужно.
const SignatureDialog = lazy(() =>
  import('@/features/signature').then((module) => ({ default: module.SignatureDialog })),
)

interface ProfileMenuProps {
  motion: NavMotion
}

function ProfileMenu({ motion }: ProfileMenuProps) {
  const { open, boxRef, buttonRef, toggle, openOnArrow, close } = useMenu()
  const [signing, setSigning] = useState(false)
  const logout = useLogoutMutation()
  const navigate = useNavigate()

  // Переход ждёт сам запрос: выход сбрасывает сессию, и панель вместе с этим меню уходит со страницы.
  const signOut = async () => {
    await logout.mutateAsync()
    await navigate({ to: '/login' })
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={openOnArrow}
        className={navRow}
        {...named(motion.wide, 'Профиль')}
      >
        <ProfileIcon />
        <Caption motion={motion} text="Профиль" />
      </button>
      {/* Лист Menu, но с отказом выхода под пунктом: отказ — не пункт меню, роль menu ему не к месту. */}
      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(floating(open, 'right-end'), 'gap-0.5 p-1 min-w-menu-min')}
      >
        <div role="menu" aria-label="Меню кабинета" className="flex flex-col">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-row=""
            onClick={() => {
              close()
              setSigning(true)
            }}
            className={menuRow}
          >
            {t('app.shell.signature.action')}
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-row=""
            onClick={() => void signOut().catch(() => undefined)}
            className={menuRow}
          >
            Выйти
          </button>
        </div>
        {logout.isError && (
          <p role="alert" className="m-0 px-2 py-1 text-caption">
            Не удалось выйти. Попробуйте ещё раз
          </p>
        )}
      </div>
      {signing && (
        <Suspense fallback={null}>
          <SignatureDialog reason="other" onClose={() => setSigning(false)} />
        </Suspense>
      )}
    </div>
  )
}

interface AppSidebarProps {
  section: Section | undefined
  project: string | undefined
  map: string | undefined
}

export function AppSidebar({ section, project, map }: AppSidebarProps) {
  const { lastMap, toggleNav } = useShellStore()
  const panel = useRef<HTMLElement>(null)
  const motion = useNavMotion(panel)
  const { wide } = motion
  const place = placeOf({ project, map }, lastMap)
  const toggleLabel = wide ? 'Свернуть панель разделов' : 'Развернуть панель разделов'

  return (
    <nav
      ref={panel}
      aria-label="Разделы"
      className={cn(
        'relative z-nav flex flex-col gap-2 px-1 py-2',
        wide
          ? 'w-sidebar [transition:width_var(--motion-transition-panelEnter)]'
          : 'w-rail [transition:width_var(--motion-transition-panelExit)]',
      )}
    >
      <div className="ml-1">
        <IconButton
          label={toggleLabel}
          data-tip-place="right"
          data-tip-gap="12"
          // Подсказка кнопки левой панели есть и у раскрытой панели.
          data-tip-open=""
          aria-expanded={wide}
          aria-controls="app-sections"
          onClick={toggleNav}
        >
          <PanelIcon wide={wide} />
        </IconButton>
      </div>
      <ul id="app-sections" className="flex flex-col gap-1 m-0 p-0 list-none">
        <li>
          <NavLink
            {...mapLink(place)}
            motion={motion}
            label="Карта"
            icon={<MapIcon />}
            current={section === 'map'}
          />
        </li>
        <li>
          <NavLink
            {...filesLink(place)}
            motion={motion}
            label="Файлы"
            icon={<FilesIcon />}
            current={section === 'files'}
          />
        </li>
      </ul>
      <div className="flex flex-col gap-1 mt-auto">
        <NavLink
          to="/learning"
          motion={motion}
          label="Помощь"
          icon={<HelpIcon />}
          current={section === 'help'}
        />
        <ProfileMenu motion={motion} />
      </div>
    </nav>
  )
}
