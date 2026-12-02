// Тестовый вход mock-слоя: MSW в Node на тех же обработчиках и сценариях, что и mock-режим приложения.
// Импортируется только из *.test.*; в бандл не попадает.
import { setupServer } from 'msw/node'
import { db } from '../../api/mock/db'
import { buildHandlers } from '../../api/mock/handlers'
import { loadScenario, type Scenario, type ScenarioOptions } from '../../api/mock/scenarios'

export { HttpResponse, http } from 'msw'
export type { Scenario, ScenarioOptions }
export { db }

export const server = setupServer()

const unhandled: string[] = []
server.events.on('request:unhandled', ({ request }) => {
  unhandled.push(`${request.method} ${new URL(request.url).pathname}`)
})

// Таймер взят до тестов: vi.useFakeTimers в тесте не остановит проверку после него.
const nextTask = globalThis.setTimeout

// Подключает MSW к тестам файла: перед каждым тестом — чистая база в сценарии и обработчики эталона.
// Ошибку запроса без обработчика глотают Query и формы — тест роняет проверка после него.
export function setupMockApi(
  scenario: Scenario = 'authenticated',
  options: ScenarioOptions = {},
): void {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  beforeEach(() => {
    loadScenario(db, scenario, options)
    server.resetHandlers(...buildHandlers(db, scenario))
    // После afterEach и очистки Testing Library, через задачу цикла событий: обработчик MSW ищет за
    // микрозадачи — запрос, которого тест не дождался, роняет свой тест, а не следующий.
    onTestFinished(async () => {
      await new Promise((resolve) => nextTask(resolve, 0))
      const seen = unhandled.splice(0)
      if (seen.length > 0) throw new Error(`Запрос без обработчика: ${seen.join(', ')}`)
    })
  })
  afterAll(() => server.close())
}

// Сменить сценарий посреди теста (гость → вошёл и обратно).
export function setScenario(scenario: Scenario, options: ScenarioOptions = {}): void {
  loadScenario(db, scenario, options)
  server.resetHandlers(...buildHandlers(db, scenario))
}
