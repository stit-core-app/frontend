import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/mini'

// Открытая статья — в адресе: ссылку на статью можно переслать, обновлённая страница откроет её же. Без параметра и с
// неизвестной статьёй — первая статья оглавления.
const LearningSearch = z.object({
  panel: z.catch(z.optional(z.string()), undefined),
})

export const Route = createFileRoute('/_cabinet/learning')({
  validateSearch: LearningSearch,
  staticData: {
    section: 'help',
    loading: {
      title: 'obuchenie.obuchenie-i-baza.loading.title',
      status: 'obuchenie.obuchenie-i-baza.loading-initial.status',
      failed: {
        message: 'obuchenie.obuchenie-i-baza.error-load.inline-message',
        retry: 'obuchenie.obuchenie-i-baza.retry.action',
      },
    },
  },
  // Статьи и их лист — отдельным чанком: в начальную загрузку кабинета База знаний не входит.
  loader: async ({ context }) => {
    const { guideQueryOptions } = await import('@/entities/xpm-hint')
    return context.queryClient.ensureQueryData(guideQueryOptions())
  },
})
