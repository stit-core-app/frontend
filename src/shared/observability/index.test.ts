import { initObservability } from './index'

const config = vi.hoisted(() => ({
  SENTRY_DSN: '',
  SENTRY_ENVIRONMENT: 'staging',
  RELEASE: 'v1.2.3',
}))
const sentry = vi.hoisted(() => ({ init: vi.fn() }))
const vitals = vi.hoisted(() => ({
  onCLS: vi.fn(),
  onINP: vi.fn(),
  onLCP: vi.fn(),
  onFCP: vi.fn(),
  onTTFB: vi.fn(),
}))

vi.mock('@/shared/config', () => ({ runtimeConfig: config }))
vi.mock('@sentry/react', () => sentry)
vi.mock('web-vitals', () => vitals)

beforeEach(() => {
  config.SENTRY_DSN = ''
  vi.clearAllMocks()
})
afterEach(() => vi.unstubAllEnvs())

// Колбэк, которым initObservability подписался на метрику LCP.
async function lcpReport() {
  initObservability()
  await vi.waitFor(() => expect(vitals.onTTFB).toHaveBeenCalled())
  return vitals.onLCP.mock.calls[0]?.[0] as (metric: { name: string; value: number }) => void
}

describe('initObservability', () => {
  it('без DSN Sentry не включается', async () => {
    initObservability()
    await vi.waitFor(() => expect(vitals.onLCP).toHaveBeenCalled())

    expect(sentry.init).not.toHaveBeenCalled()
  })

  it('с DSN — один init со средой и релизом из конфига', async () => {
    config.SENTRY_DSN = 'https://key@sentry.example/1'

    initObservability()

    await vi.waitFor(() => expect(sentry.init).toHaveBeenCalledTimes(1))
    expect(sentry.init).toHaveBeenCalledWith({
      dsn: 'https://key@sentry.example/1',
      environment: 'staging',
      release: 'v1.2.3',
      tracesSampleRate: 0.1,
    })
  })

  it('подписывается на пять метрик web-vitals и в dev печатает значение', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    const report = await lcpReport()

    for (const subscribe of Object.values(vitals)) expect(subscribe).toHaveBeenCalledTimes(1)
    report({ name: 'LCP', value: 1234.567 })
    expect(info).toHaveBeenCalledWith('[web-vitals] LCP: 1234.57')
    info.mockRestore()
  })

  it('в prod-сборке значение метрики в консоль не печатается', async () => {
    vi.stubEnv('DEV', false)
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    const report = await lcpReport()
    report({ name: 'LCP', value: 1234.567 })

    expect(info).not.toHaveBeenCalled()
    info.mockRestore()
  })
})
