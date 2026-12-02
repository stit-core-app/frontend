import { apiClient } from '@/shared/api'
import { db, HttpResponse, http, server, setScenario, setupMockApi } from '@/shared/lib/testing'

// На уровне файла: перед каждым тестом — чистая база в сценарии и обработчики mock-слоя.
setupMockApi('populated')

it('сбой сервера на запросе сессии — ошибка с кодом ответа', async () => {
  // Сменить сценарий посреди теста: тот же populated, но гостем.
  setScenario('populated', { signedIn: false })
  // Состояние «сервера» читается и правится через db.
  expect(db.session.count()).toBe(0)
  // Подменить ответ ручки на один тест.
  server.use(http.get('/api/v1/session', () => HttpResponse.json(null, { status: 500 })))
  await expect(apiClient.get('/v1/session')).rejects.toMatchObject({ status: 500 })
})
