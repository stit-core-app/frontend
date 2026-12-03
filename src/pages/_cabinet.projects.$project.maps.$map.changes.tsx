import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/mini'
import { mapChangesQueryOptions, PENDING_STATES, type PendingFilter } from '@/entities/change'

// Отбор и выбранная правка — в адресе: после перезагрузки разбор идёт с того же места. «Все» — без отбора в адресе.
const ChangesSearch = z.object({
  filter: z.catch(z.optional(z.enum(['assumed', 'collisions'])), undefined),
  panel: z.catch(z.optional(z.coerce.number().check(z.int(), z.minimum(1))), undefined),
})

// Карта нужна разбору: «где» и «поле» словами — из её содержания, столкновение — из её неразобранных правок. Сущность
// карты — динамическим импортом: в начальный чанк она не входит.
async function prefetchChanges(
  client: QueryClient,
  project: string,
  map: string,
  filter: PendingFilter,
): Promise<void> {
  const { xpmMapQueryOptions } = await import('@/entities/xpm-map')
  await Promise.all([
    client.ensureQueryData(xpmMapQueryOptions(project, map)),
    client.ensureQueryData(mapChangesQueryOptions(project, map, PENDING_STATES[filter])),
  ])
}

export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/changes')({
  validateSearch: ChangesSearch,
  staticData: {
    loading: {
      title: 'pravki.spisok-pravok.loading.title',
      status: 'pravki.spisok-pravok.loading-initial.status',
      failed: {
        message: 'pravki.spisok-pravok.error-load.inline-message',
        retry: 'pravki.spisok-pravok.retry.action',
      },
    },
  },
  loaderDeps: ({ search }): { filter: PendingFilter } => ({ filter: search.filter ?? 'all' }),
  loader: ({ context, params, deps }) =>
    prefetchChanges(context.queryClient, params.project, params.map, deps.filter),
})
