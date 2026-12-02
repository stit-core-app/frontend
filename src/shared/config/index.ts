import { z } from 'zod'

const RuntimeConfigSchema = z.object({
  API_BASE_URL: z.string().default('/api'),
  // Дефолт зависит от сборки: dev без env — mock, prod-образ — real
  // (иначе прод молча стартует с MSW). Override: VITE_API_MODE или __APP_CONFIG__.
  API_MODE: z.enum(['mock', 'real']).default(import.meta.env.DEV ? 'mock' : 'real'),
  // Сценарий mock-режима — из списка FSD-карты (shared/api/mock/scenarios) или его псевдоним.
  MOCK_SCENARIO: z
    .enum([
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
      'authenticated',
      'error',
    ])
    .default('populated'),
  MOCK_DEVTOOLS: z.boolean().default(false),
  SENTRY_DSN: z.string().default(''),
  SENTRY_ENVIRONMENT: z.string().default('development'),
  RELEASE: z.string().default('dev'),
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
