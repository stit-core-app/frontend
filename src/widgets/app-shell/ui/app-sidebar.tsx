import { createLink, linkOptions, useNavigate } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import { useLogoutMutation } from '@/entities/session'
import { cn, useMenu } from '@/shared/lib'
import { IconButton } from '@/shared/ui/icon-button'
import { menuRow } from '@/shared/ui/menu'
import { floating } from '@/shared/ui/popover'
import { type Place, placeOf } from '../lib/place'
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

interface NavAnchorProps extends ComponentProps<'a'> {
  wide: boolean
  label: string
  icon: ReactNode
  current?: boolean
}

// Текущий раздел объявляет экран. Роутер отметил бы ссылку по адресу: «Карта», которая ведёт к списку проектов,
// стала бы текущей на нём самом.
const NavLink = createLink(({ wide, label, icon, current = false, ...anchor }: NavAnchorProps) => (
  <a
    {...anchor}
    {...named(wide, label)}
    aria-current={current ? 'page' : undefined}
    className={cn(navRow, navCurrent)}
  >
    {icon}
    {wide && label}
  </a>
))

interface ProfileMenuProps {
  wide: boolean
}

function ProfileMenu({ wide }: ProfileMenuProps) {
  const { open, boxRef, buttonRef, toggle, openOnArrow } = useMenu()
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
        {...named(wide, 'Профиль')}
      >
        <ProfileIcon />
        {wide && 'Профиль'}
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
    </div>
  )
}

interface AppSidebarProps {
  section: Section | undefined
  project: string | undefined
  map: string | undefined
}

export function AppSidebar({ section, project, map }: AppSidebarProps) {
  const { navWide: wide, lastMap, toggleNav } = useShellStore()
  const place = placeOf({ project, map }, lastMap)
  const toggleLabel = wide ? 'Свернуть панель разделов' : 'Развернуть панель разделов'

  return (
    <nav
      aria-label="Разделы"
      className={cn('relative z-nav flex flex-col gap-2 px-1 py-2', wide ? 'w-sidebar' : 'w-rail')}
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
            wide={wide}
            label="Карта"
            icon={<MapIcon />}
            current={section === 'map'}
          />
        </li>
        <li>
          <NavLink
            {...filesLink(place)}
            wide={wide}
            label="Файлы"
            icon={<FilesIcon />}
            current={section === 'files'}
          />
        </li>
      </ul>
      <div className="flex flex-col gap-1 mt-auto">
        <NavLink
          to="/learning"
          wide={wide}
          label="Помощь"
          icon={<HelpIcon />}
          current={section === 'help'}
        />
        <ProfileMenu wide={wide} />
      </div>
    </nav>
  )
}
