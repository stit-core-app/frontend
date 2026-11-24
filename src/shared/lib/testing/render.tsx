import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

// Клиент на тест: без повторов (ошибка видна сразу) и без общего кеша между тестами.
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

interface RenderOptions {
  // Пути, куда компонент может увести (navigate, Link): тест сверяет router.state.location.pathname.
  stubs?: string[]
  queryClient?: QueryClient
}

// Компонент слайса с Query и роутером: рендерится на «/» маленького дерева маршрутов в памяти.
export function renderWithProviders(ui: ReactNode, options: RenderOptions = {}) {
  const queryClient = options.queryClient ?? createTestQueryClient()
  const rootRoute = createRootRoute({ component: Outlet })
  const routes = [
    createRoute({ getParentRoute: () => rootRoute, path: '/', component: () => <>{ui}</> }),
    ...(options.stubs ?? []).map((path) =>
      createRoute({
        getParentRoute: () => rootRoute,
        path,
        component: () => <p>stub {path}</p>,
      }),
    ),
  ]
  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const view = render(
    <QueryClientProvider client={queryClient}>
      {/* Дерево теста не совпадает с зарегистрированным деревом приложения — тип роутера свой. */}
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  return { ...view, queryClient, router }
}
