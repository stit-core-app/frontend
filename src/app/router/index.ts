import { createRouter } from '@tanstack/react-router'
import { queryClient } from '@/app/providers'
import { routerDefaults } from './defaults'
import { routeTree } from './routeTree.gen'

export const router = createRouter({
  ...routerDefaults,
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  // Своё место полотно держит само: роутер по «Назад» вернул бы окну карты прокрутку, но не масштаб, — карта прыгнула бы.
  scrollRestoration: (): boolean =>
    !router.state.matches.some((match) => match.staticData.canvas === true),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
