import { Outlet, useMatches } from '@tanstack/react-router'
import { useRef } from 'react'
import { useSession } from '@/entities/session'
import { cn } from '@/shared/lib'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import { Toaster } from '@/shared/ui/toast'
import { TooltipLayer } from '@/shared/ui/tooltip'
import { useHere } from '../lib/use-here'
import { useScreenFocus } from '../lib/use-screen-focus'
import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'
import { LeaveGuard } from './leave-guard'

export function AppShell() {
  const { isAuthenticated } = useSession()
  const { project, map } = useHere()
  const section = useMatches({
    select: (matches) => matches.findLast((match) => match.staticData.section)?.staticData.section,
  })
  const canvas = useMatches({
    select: (matches) => matches.some((match) => match.staticData.canvas),
  })
  const main = useRef<HTMLElement>(null)
  useScreenFocus(main)

  return (
    <SidePanelProvider>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] min-h-full desktop:h-full bg-canvas">
        {isAuthenticated && (
          <>
            <AppHeader project={project} map={map} />
            <AppSidebar section={section} project={project?.slug} map={map?.slug} />
          </>
        )}
        <div
          className={cn(
            'relative isolate flex min-w-0 min-h-0',
            isAuthenticated
              ? 'bg-sheet border-t border-l border-subtle rounded-tl-sheet overflow-hidden'
              : 'col-span-2 row-span-2',
          )}
        >
          <main
            ref={main}
            className={cn(
              'isolate flex-1 min-w-0',
              canvas ? 'flex flex-col overflow-hidden' : 'p-page overflow-auto overscroll-contain',
            )}
          >
            <Outlet />
          </main>
          <SidePanelSlot />
          <Toaster />
        </div>
      </div>
      <TooltipLayer />
      <LeaveGuard />
    </SidePanelProvider>
  )
}
