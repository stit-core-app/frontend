import type { RuntimeConfig } from './index'

// runtimeConfig считается один раз при загрузке модуля: каждый кейс грузит модуль заново
// со своим window.__APP_CONFIG__ и своим env сборки.
async function load(
  appConfig?: unknown,
  env: Record<string, string | boolean> = {},
): Promise<RuntimeConfig> {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value as string)
  if (appConfig === undefined) delete window.__APP_CONFIG__
  else window.__APP_CONFIG__ = appConfig
  return (await import('./index')).runtimeConfig
}

afterEach(() => {
  vi.unstubAllEnvs()
  delete window.__APP_CONFIG__
})

describe('runtimeConfig', () => {
  it('dev-сборка без конфигурации — дефолты с mock-режимом', async () => {
    expect(await load()).toEqual({
      API_BASE_URL: '/api',
      API_MODE: 'mock',
      MOCK_SCENARIO: 'populated',
      MOCK_DEVTOOLS: false,
      SENTRY_DSN: '',
      SENTRY_ENVIRONMENT: 'development',
      RELEASE: 'dev',
    })
  })

  it('prod-сборка без конфигурации идёт в настоящий API, а не в MSW', async () => {
    expect((await load({}, { DEV: false })).API_MODE).toBe('real')
  })

  it('env сборки задаёт режим, сценарий и devtools', async () => {
    const config = await load(
      {},
      { VITE_API_MODE: 'real', VITE_MOCK_SCENARIO: 'empty', VITE_MOCK_DEVTOOLS: '1' },
    )
    expect(config).toMatchObject({ API_MODE: 'real', MOCK_SCENARIO: 'empty', MOCK_DEVTOOLS: true })
  })

  it('конфиг контейнера (window.__APP_CONFIG__) важнее env сборки', async () => {
    const config = await load(
      {
        API_MODE: 'real',
        API_BASE_URL: 'https://api.example.com',
        SENTRY_DSN: 'https://k@s/1',
        RELEASE: 'v1.2.3',
      },
      { VITE_API_MODE: 'mock' },
    )
    expect(config).toMatchObject({
      API_MODE: 'real',
      API_BASE_URL: 'https://api.example.com',
      SENTRY_DSN: 'https://k@s/1',
      RELEASE: 'v1.2.3',
    })
  })

  it.each([null, 'строка', 42])(
    'window.__APP_CONFIG__ = %j — не объект, работают дефолты',
    async (value) => {
      expect((await load(value)).API_BASE_URL).toBe('/api')
    },
  )

  it.each(['locked', 'offline', 'populated'])(
    'сценарий %s — из списка FSD-карты',
    async (scenario) => {
      expect((await load({ MOCK_SCENARIO: scenario })).MOCK_SCENARIO).toBe(scenario)
    },
  )

  it('значение вне списка — отказ старта с именем ключа', async () => {
    await expect(load({ API_MODE: 'prod' })).rejects.toThrow(/API_MODE/)
    await expect(load({ MOCK_SCENARIO: 'chaos' })).rejects.toThrow(/MOCK_SCENARIO/)
    // Псевдонимов больше нет: error — это error-load, authenticated — populated.
    await expect(load({ MOCK_SCENARIO: 'error' })).rejects.toThrow(/MOCK_SCENARIO/)
    await expect(load({ MOCK_SCENARIO: 'authenticated' })).rejects.toThrow(/MOCK_SCENARIO/)
  })
})
