import { z } from 'zod/mini'

const RuntimeConfigSchema = z.object({
  API_BASE_URL: z._default(z.string(), '/api'),
  // Дефолт зависит от сборки: dev без env — mock, prod-образ — real
  // (иначе прод молча стартует с MSW). Override: VITE_API_MODE или __APP_CONFIG__.
  API_MODE: z._default(z.enum(['mock', 'real']), import.meta.env.DEV ? 'mock' : 'real'),
  // Сценарий mock-режима — из списка FSD-карты (shared/api/mock/scenarios).
  MOCK_SCENARIO: z._default(
    z.enum([
      'empty',
      'populated',
      'overflow-many',
      'loading-initial',
      'error-load',
      'partial-failure',
      'not-found',
      'archived-deleted',
      'read-only',
      'locked',
      'stale',
      'offline',
      'error-action',
    ]),
    'populated',
  ),
  MOCK_DEVTOOLS: z._default(z.boolean(), false),
  SENTRY_DSN: z._default(z.string(), ''),
  SENTRY_ENVIRONMENT: z._default(z.string(), 'development'),
  RELEASE: z._default(z.string(), 'dev'),
})

export type RuntimeConfig = z.infer<typeof RuntimeConfigSchema>

declare global {
  interface Window {
    __APP_CONFIG__?: unknown
  }
}

function readConfig(): RuntimeConfig {
  const fromWindow: object =
    typeof window !== 'undefined' &&
    typeof window.__APP_CONFIG__ === 'object' &&
    window.__APP_CONFIG__ !== null
      ? window.__APP_CONFIG__
      : {}
  const fromEnv = {
    API_MODE: import.meta.env.VITE_API_MODE,
    MOCK_SCENARIO: import.meta.env.VITE_MOCK_SCENARIO,
    MOCK_DEVTOOLS: import.meta.env.VITE_MOCK_DEVTOOLS === '1',
  }
  return RuntimeConfigSchema.parse({ ...fromEnv, ...fromWindow })
}

export const runtimeConfig = readConfig()
