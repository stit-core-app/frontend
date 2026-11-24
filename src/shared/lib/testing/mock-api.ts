// Тестовый вход mock-слоя: MSW в Node на тех же обработчиках и сценариях, что и mock-режим приложения.
// Импортируется только из *.test.*; в бандл не попадает.
import { setupServer } from 'msw/node'
import { db } from '../../api/mock/db'
import { buildHandlers } from '../../api/mock/handlers'
import { loadScenario, type Scenario } from '../../api/mock/scenarios'

export { HttpResponse, http } from 'msw'
export type { Scenario }
export { db }

export const server = setupServer()

const unhandled: string[] = []
server.events.on('request:unhandled', ({ request }) => {
  unhandled.push(`${request.method} ${new URL(request.url).pathname}`)
})

// Подключает MSW к тестам файла: перед каждым тестом — чистая база в сценарии и обработчики эталона.
// Запрос без обработчика MSW обрывает, не пуская в сеть, но его ошибку глотают Query и формы — тест
// роняет проверка после него.
export function setupMockApi(scenario: Scenario = 'authenticated'): void {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  beforeEach(() => {
    loadScenario(db, scenario)
    server.resetHandlers(...buildHandlers(db, scenario === 'error'))
  })
  afterEach(() => {
    const seen = unhandled.splice(0)
    if (seen.length > 0) throw new Error(`Запрос без обработчика: ${seen.join(', ')}`)
  })
  afterAll(() => server.close())
}

// Сменить сценарий посреди теста (гость → вошёл и обратно).
export function setScenario(scenario: Scenario): void {
  loadScenario(db, scenario)
  server.resetHandlers(...buildHandlers(db, scenario === 'error'))
}
