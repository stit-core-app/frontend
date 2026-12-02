import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { routerDefaults } from '@/app/router/defaults'
import { routeTree } from '@/app/router/routeTree.gen'
import { createTestQueryClient, db, HttpResponse, http, server } from '@/shared/lib/testing'

// Приложение целиком на адресе path: настоящее дерево маршрутов (охрана, loader, app-shell),
// история — в памяти, клиент запросов — свой на тест.
export function renderApp(path: string) {
  const queryClient = createTestQueryClient()
  const router = createRouter({
    ...routerDefaults,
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

// Ответ getMap бэкенда с этим содержимым: папка, версия, доступ и пустые правки — как у карты клиники в моке.
export function mapResponse(content: unknown) {
  return {
    data: {
      map: 'zapis-k-vrachu',
      name: 'Запись к врачу',
      ref: 'xpm:map:zapis-k-vrachu',
      status: 'draft',
      version: 7,
      folder: { access: 'editable', sync: 'ok' },
      source: '',
      content,
      order: { stages: [], channels: [], nodes: [], zones: [], corridors: [] },
      pending: [],
      locked: [],
    },
  }
}

// У дорожки и точки один id, у триггера в id дефис.
const SMALL_MAP = mapResponse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: '1', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: '1', name: 'Выбор' },
    { id: 'Т-1', type: 'trigger', lane: '1', name: 'Есть время?' },
    { id: 'С1', type: 'event', lane: '1', name: 'Симптомы' },
  ],
})

// После setupMockApi: «Запись к врачу» — маленькая. Учебная раскладывается почти секунду и ещё секунды ищется
// по ролям: она нужна только тесту, который проверяет её саму.
export function setupSmallMap(): void {
  // Холст — ленивый модуль: без прогрева первый тест файла платит за его загрузку и под нагрузкой не укладывается в
  // секунду ожидания findByRole. Прогрев — один раз на файл, до тестов; ожидания интерфейса остаются прежними.
  beforeAll(async () => {
    await import('@/pages/_cabinet.projects.$project.maps.$map._canvas.lazy')
  })
  beforeEach(() => {
    const clinic = db.project.findFirst({ where: { org: { equals: 'klinika' } } })
    server.use(
      http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () =>
        HttpResponse.json(SMALL_MAP),
      ),
    )
  })
}
