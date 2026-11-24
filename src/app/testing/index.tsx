import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { routeTree } from '@/app/router/routeTree.gen'
import { createTestQueryClient } from '@/shared/lib/testing'

// Приложение целиком на адресе path: настоящее дерево маршрутов (охрана, loader, app-shell),
// история — в памяти, клиент запросов — свой на тест.
export function renderApp(path: string) {
  const queryClient = createTestQueryClient()
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { ...view, queryClient, router }
}
