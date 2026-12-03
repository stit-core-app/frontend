import { waitFor } from '@testing-library/react'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import {
  createTestQueryClient,
  renderWithProviders,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { stubTextSizes } from '../testing'
import { ProjectMapPreview } from './project-map-preview'

setupMockApi('populated')

const MAP = { project: 'clinic', map: 'zapis-k-vrachu' }

// Холст 400 × 300 px рисует в журнал знаки: круг ключевой точки — arc, ромб — closePath.
function drawing() {
  const signs: string[] = []
  const context = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'arc' || name === 'closePath') return () => signs.push(name)
        // ширина подписи — для переноса имён точек
        if (name === 'measureText') return () => ({ width: 0 })
        return () => undefined
      },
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
  })
  return signs
}

// Запросы карты к API.
function asked() {
  const urls: string[] = []
  server.events.on('request:start', ({ request }) => {
    if (new URL(request.url).pathname.endsWith(`/maps/${MAP.map}`)) urls.push(request.url)
  })
  onTestFinished(() => {
    server.events.removeAllListeners('request:start')
  })
  return urls
}

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('миниатюра карты проекта', () => {
  it('карты в кеше нет — она запрашивается и рисуется', async () => {
    const signs = drawing()
    const urls = asked()
    renderWithProviders(<ProjectMapPreview {...MAP} version={0} />)

    await waitFor(() => expect(signs.length).toBeGreaterThan(0))
    expect(urls.length).toBeGreaterThan(0)
  })

  it('окно карты уже загрузило карту — без запроса; версия в списке другая — запрос заново', async () => {
    const queryClient = createTestQueryClient()
    const { version } = await queryClient.fetchQuery(xpmMapQueryOptions(MAP.project, MAP.map))
    const signs = drawing()
    const urls = asked()
    const { unmount } = renderWithProviders(<ProjectMapPreview {...MAP} version={version} />, {
      queryClient,
    })

    await waitFor(() => expect(signs.length).toBeGreaterThan(0))
    expect(urls).toEqual([])
    unmount()

    renderWithProviders(<ProjectMapPreview {...MAP} version={version + 1} />, { queryClient })
    await waitFor(() => expect(urls).toHaveLength(1))
  })
})
