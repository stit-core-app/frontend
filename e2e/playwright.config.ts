import { availableParallelism } from 'node:os'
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
  // Тест дыма идёт секунды: зависшая страница стоит гейту 15 с на попытку, а не 30 по умолчанию.
  timeout: 15_000,
  workers: Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2))),
  reporter: 'list',
  use: {
    // Трасса — у каждой упавшей попытки: флак, который прошёл повтором, разбирается по ней.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
