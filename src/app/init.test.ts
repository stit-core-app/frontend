import { i18n } from '@/shared/i18n'
import { bootstrap } from './init'

const config = vi.hoisted((): { API_MODE: 'mock' | 'real' } => ({ API_MODE: 'mock' }))
const mock = vi.hoisted(() => ({ startMockWorker: vi.fn(() => Promise.resolve()) }))
const observability = vi.hoisted(() => ({ initObservability: vi.fn() }))

vi.mock('@/shared/config', () => ({ runtimeConfig: config }))
vi.mock('@/shared/api/mock', () => mock)
vi.mock('@/shared/observability', () => observability)

beforeEach(() => vi.clearAllMocks())

describe('bootstrap', () => {
  it('в mock-режиме поднимает MSW до рендера, локаль и наблюдаемость готовы', async () => {
    config.API_MODE = 'mock'

    await bootstrap()

    expect(mock.startMockWorker).toHaveBeenCalledTimes(1)
    expect(observability.initObservability).toHaveBeenCalledTimes(1)
    expect(i18n.locale).toBe('ru')
  })

  it('в real-режиме MSW не стартует', async () => {
    config.API_MODE = 'real'

    await bootstrap()

    expect(mock.startMockWorker).not.toHaveBeenCalled()
    expect(observability.initObservability).toHaveBeenCalledTimes(1)
  })
})
