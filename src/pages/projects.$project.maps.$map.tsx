import { createFileRoute, redirect } from '@tanstack/react-router'
import { sessionQueryOptions } from '@/entities/session'

// Здесь только охрана. Страница с холстом и схемой карты — ленивый чанк соседнего .lazy-файла: в начальную
// загрузку кабинета они не входят.
export const Route = createFileRoute('/projects/$project/maps/$map')({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions)
    if (!session) throw redirect({ to: '/login' })
  },
})
