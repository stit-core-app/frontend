import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/mini'
import { projectsQueryOptions } from '@/entities/project'

// Вкладка — в адресе: архив открывается ссылкой; без параметра — «В работе».
const ProjectsSearch = z.object({
  tab: z.catch(z.optional(z.literal('archived')), undefined),
})

// Список проектов — в _cabinet.index.lazy.tsx: в начальный чанк он не входит.
export const Route = createFileRoute('/_cabinet/')({
  validateSearch: ProjectsSearch,
  staticData: {
    loading: {
      title: 'proekty.vse-proekty.loading.title',
      status: 'proekty.vse-proekty.loading-initial.status',
      failed: {
        message: 'proekty.vse-proekty.error-load.inline-message',
        retry: 'proekty.vse-proekty.retry.action',
      },
    },
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQueryOptions()),
})
