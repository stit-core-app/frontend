import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { routeTree } from '@/app/router/routeTree.gen'
import { createTestQueryClient, HttpResponse, http, server } from '@/shared/lib/testing'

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

// У дорожки и точки один id, у триггера в id дефис.
const SMALL_MAP = {
  project: 'klinika',
  slug: 'zapis-k-vrachu',
  content: {
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
    lanes: [{ id: '1', name: 'Пациент', kind: 'актор' }],
    nodes: [
      { id: '1', type: 'point', lane: '1', name: 'Выбор' },
      { id: 'Т-1', type: 'trigger', lane: '1', name: 'Есть время?' },
      { id: 'С1', type: 'event', lane: '1', name: 'Симптомы' },
    ],
  },
}

// После setupMockApi: «Запись к врачу» — маленькая. Учебная раскладывается почти секунду и ещё секунды ищется
// по ролям: она нужна только тесту, который проверяет её саму.
export function setupSmallMap(): void {
  beforeEach(() => {
    server.use(
      http.get('/api/v1/projects/klinika/maps/zapis-k-vrachu', () => HttpResponse.json(SMALL_MAP)),
    )
  })
}
