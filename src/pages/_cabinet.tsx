import { createFileRoute, redirect } from '@tanstack/react-router'
import { sessionQueryOptions } from '@/entities/session'
import { NotFoundScreen, ServiceErrorScreen } from '@/widgets/app-shell'

// Охрана кабинета — одна на все его экраны. Гость после входа попадает туда, куда шёл.
export const Route = createFileRoute('/_cabinet')({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions)
    if (session) return
    throw redirect({
      to: '/login',
      search: location.href === '/' ? {} : { redirect: location.href },
    })
  },
  notFoundComponent: NotFoundScreen,
  errorComponent: ServiceErrorScreen,
})
