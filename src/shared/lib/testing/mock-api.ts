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

// Подключает MSW к тестам файла: перед каждым тестом — чистая база в сценарии и обработчики эталона.
// Запрос без обработчика — ошибка теста, а не поход в сеть.
export function setupMockApi(scenario: Scenario = 'authenticated'): void {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  beforeEach(() => {
    loadScenario(db, scenario)
    server.resetHandlers(...buildHandlers(db, scenario === 'error'))
  })
  afterAll(() => server.close())
}

// Сменить сценарий посреди теста (гость → вошёл и обратно).
export function setScenario(scenario: Scenario): void {
  loadScenario(db, scenario)
  server.resetHandlers(...buildHandlers(db, scenario === 'error'))
}
