import { invariant } from '@/shared/lib'
import { setupMockApi } from '@/shared/lib/testing'
import { router } from './index'

setupMockApi('authenticated')

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

describe('прокрутка при переходах', () => {
  it.each([
    ['/learning', true],
    [MAP, false],
    [`${MAP}/elements/point-1`, false],
    [`${MAP}/files`, true],
  ])('%s: роутер возвращает прежнюю — %s', async (path, restores) => {
    const { scrollRestoration } = router.options
    invariant(typeof scrollRestoration === 'function', 'прокруткой управляет функция')

    router.history.push(path)
    await router.load()

    expect(router.state.location.pathname).toBe(path)
    expect(scrollRestoration({ location: router.latestLocation })).toBe(restores)
  })
})
