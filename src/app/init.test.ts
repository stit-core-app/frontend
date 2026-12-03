import { bootstrap } from './init'

const config = vi.hoisted((): { API_MODE: 'mock' | 'real' } => ({ API_MODE: 'mock' }))
const mock = vi.hoisted(() => ({ startMockWorker: vi.fn(() => Promise.resolve()) }))
const observability = vi.hoisted(() => ({ initObservability: vi.fn() }))
// Каталог текстов тестам грузит vitest.setup.ts: локаль активна и без bootstrap — вызов видит заглушка.
const i18n = vi.hoisted(() => ({ initI18n: vi.fn(() => Promise.resolve()) }))
const providers = vi.hoisted(() => ({
  queryClient: { prefetchQuery: vi.fn(() => Promise.resolve()) },
}))
const session = vi.hoisted(() => ({ sessionQueryOptions: { queryKey: ['session'] } }))

vi.mock('@/shared/config', () => ({ runtimeConfig: config }))
vi.mock('@/shared/api/mock', () => mock)
vi.mock('@/shared/observability', () => observability)
vi.mock('@/shared/i18n', () => i18n)
vi.mock('@/app/providers', () => providers)
vi.mock('@/entities/session', () => session)

const fonts = { load: vi.fn(() => Promise.resolve([])) }

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })
})

describe('bootstrap', () => {
  it('в mock-режиме поднимает MSW до рендера, локаль и наблюдаемость готовы', async () => {
    config.API_MODE = 'mock'

    await bootstrap()

    expect(mock.startMockWorker).toHaveBeenCalledTimes(1)
    expect(observability.initObservability).toHaveBeenCalledTimes(1)
    expect(i18n.initI18n).toHaveBeenCalledTimes(1)
  })

  it('каталог строк и MSW — рядом; сессию спрашивает, как только поднялся MSW, — до отрисовки', async () => {
    config.API_MODE = 'mock'
    let started: () => void = () => undefined
    mock.startMockWorker.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          started = resolve
        }),
    )

    const done = bootstrap()
    await vi.waitFor(() => expect(mock.startMockWorker).toHaveBeenCalledTimes(1))
    expect(i18n.initI18n).toHaveBeenCalledTimes(1)
    expect(providers.queryClient.prefetchQuery).not.toHaveBeenCalled()

    started()
    await done
    await vi.waitFor(() =>
      expect(providers.queryClient.prefetchQuery).toHaveBeenCalledWith(session.sessionQueryOptions),
    )
  })

  it('в real-режиме MSW не стартует, сессию спрашивает сразу', async () => {
    config.API_MODE = 'real'

    await bootstrap()

    expect(mock.startMockWorker).not.toHaveBeenCalled()
    expect(observability.initObservability).toHaveBeenCalledTimes(1)
    await vi.waitFor(() =>
      expect(providers.queryClient.prefetchQuery).toHaveBeenCalledWith(session.sessionQueryOptions),
    )
  })

  it('шрифты — прямое начертание и курсив, кириллица и латиница — грузит с запуска', async () => {
    await bootstrap()

    expect(fonts.load).toHaveBeenCalledWith('1em "Noto Sans"', 'АаAa')
    expect(fonts.load).toHaveBeenCalledWith('italic 1em "Noto Sans"', 'АаAa')
  })

  it('шрифт не загрузился, сессия не пришла, шрифтов в браузере нет — запуск всё равно идёт', async () => {
    config.API_MODE = 'real'
    fonts.load
      .mockImplementationOnce(() => Promise.reject(new Error('шрифт')))
      .mockImplementationOnce(() => Promise.reject(new Error('шрифт')))
    providers.queryClient.prefetchQuery.mockImplementationOnce(() =>
      Promise.reject(new Error('сеть')),
    )

    await expect(bootstrap()).resolves.toBeUndefined()
    await vi.waitFor(() => expect(providers.queryClient.prefetchQuery).toHaveBeenCalledTimes(1))

    Reflect.deleteProperty(document, 'fonts')
    fonts.load.mockClear()
    await expect(bootstrap()).resolves.toBeUndefined()
    expect(fonts.load).not.toHaveBeenCalled()
  })
})
