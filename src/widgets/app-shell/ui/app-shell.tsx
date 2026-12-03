import { Outlet, useMatches } from '@tanstack/react-router'
import { useRef } from 'react'
import { useSession } from '@/entities/session'
import { cn, useOnlyMapStep } from '@/shared/lib'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import { Toaster } from '@/shared/ui/toast'
import { TooltipLayer } from '@/shared/ui/tooltip'
import { useHere } from '../lib/use-here'
import { useOnlyMapMotion } from '../lib/use-only-map-motion'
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
  // «Только карта»: лист с картой — во всё окно поверх шапки и разделов, они гаснут и не берут фокус.
  const shell = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const step = useOnlyMapStep()
  const only = step !== 'off'
  useOnlyMapMotion({ root: shell, sheet })

  return (
    <SidePanelProvider>
      <div
        ref={shell}
        data-only-map={only ? step : undefined}
        className="grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] min-h-full desktop:h-full bg-canvas"
      >
        {isAuthenticated && (
          <div data-chrome="" inert={only} className={cn('contents', step === 'on' && 'invisible')}>
            <AppHeader project={project} map={map} />
            <AppSidebar section={section} project={project?.slug} map={map?.slug} />
          </div>
        )}
        <div
          ref={sheet}
          className={cn(
            'isolate flex min-w-0 min-h-0',
            only ? 'fixed inset-0 z-raised bg-sheet overflow-hidden' : 'relative',
            !only &&
              (isAuthenticated
                ? 'bg-sheet border-t border-l border-subtle rounded-tl-sheet overflow-hidden'
                : 'col-span-2 row-span-2'),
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
