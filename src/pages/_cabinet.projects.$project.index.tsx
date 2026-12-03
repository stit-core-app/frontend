import { createFileRoute } from '@tanstack/react-router'

// Карты проекта — в _cabinet.projects.$project.index.lazy.tsx: в начальный чанк они не входят.
export const Route = createFileRoute('/_cabinet/projects/$project/')({
  staticData: {
    loading: {
      title: 'proekty.karty-v-proekte.loading.title',
      status: 'proekty.karty-v-proekte.loading-initial.status',
      failed: {
        message: 'proekty.karty-v-proekte.error-load.inline-message',
        retry: 'proekty.karty-v-proekte.retry.action',
      },
    },
  },
})
