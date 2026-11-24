import { defineConfig, devices } from '@playwright/test'

// Дым идёт по prod-сборке из pnpm build: dist/ и API-заглушку отдаёт сервер теста (fixtures.ts) на порту, который
// дала система, — чужой сервер не переиспользуется, а прогоны в разных рабочих копиях не мешают друг другу.
export default defineConfig({
  testDir: './',
  fullyParallel: true,
  forbidOnly: true,
  // Один повтор: на машине с Docker Chromium рвёт запросы страницы (net::ERR_NETWORK_CHANGED), когда меняются
  // сетевые интерфейсы, — тест падает не по своей причине.
  retries: 1,
  workers: 4,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
