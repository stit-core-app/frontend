import { act, screen, waitFor } from '@testing-library/react'
import { renderApp } from '@/app/testing'
import { server, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

// Наблюдатель видимости: карточки далеко от экрана, пока тест не подведёт их — near().
function farFromScreen() {
  const watched: [IntersectionObserverCallback, Element][] = []
  class Observer {
    readonly #report: IntersectionObserverCallback
    constructor(report: IntersectionObserverCallback) {
      this.#report = report
    }
    observe(target: Element) {
      watched.push([this.#report, target])
      this.#report([entry(target, false)], this as unknown as IntersectionObserver)
    }
    unobserve() {
      return undefined
    }
    disconnect() {
      return undefined
    }
  }
  vi.stubGlobal('IntersectionObserver', Observer)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  return () => {
    for (const [report, target] of watched) {
      report([entry(target, true)], {} as IntersectionObserver)
    }
  }
}

const entry = (target: Element, isIntersecting: boolean) =>
  ({ target, isIntersecting }) as unknown as IntersectionObserverEntry

// Холст 400 × 300 px рисует в журнал знаки: круг ключевой точки — arc, ромб — closePath.
function drawing() {
  const signs: string[] = []
  const context = new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'arc' || name === 'closePath' ? () => signs.push(name) : () => undefined,
      set: () => true,
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  for (const [key, value] of [
    ['clientWidth', 400],
    ['clientHeight', 300],
  ] as const) {
    Object.defineProperty(HTMLCanvasElement.prototype, key, { configurable: true, value })
  }
  onTestFinished(() => {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientWidth')
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientHeight')
    vi.restoreAllMocks()
  })
  return signs
}

// Запросы карт к API.
function asked() {
  const maps: string[] = []
  server.events.on('request:start', ({ request }) => {
    const { pathname } = new URL(request.url)
    if (pathname.includes('/maps/')) maps.push(pathname)
  })
  onTestFinished(() => {
    server.events.removeAllListeners('request:start')
  })
  return maps
}

describe('миниатюра карты в карточке', () => {
  it('карточка далеко от экрана — карта не запрашивается; подошла к экрану — нарисована в рамке', async () => {
    // Холст карты — уже загруженной частью: миниатюра, если бы её звали, успела бы запросить карту.
    await import('@/widgets/xpm-canvas')
    const near = farFromScreen()
    const signs = drawing()
    const maps = asked()
    renderApp('/projects/clinic')
    await screen.findByRole('article', { name: 'Запись к врачу' })
    await new Promise((done) => setTimeout(done, 300))
    expect(maps).toEqual([])

    act(near)
    await waitFor(() => expect(signs.length).toBeGreaterThan(0), { timeout: 10_000 })
    expect(maps.some((path) => path.endsWith('/maps/zapis-k-vrachu'))).toBe(true)
  })
})
