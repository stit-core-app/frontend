import { delay, HttpResponse, http } from 'msw'
import type { ScenarioName } from '../scenarios'
import { problem } from './session'

const failure = () => problem(500, 'Internal Server Error', 'INTERNAL')

// Сбои сценария стоят перед обычными ручками и перехватывают свою часть API; вход и учётная запись отвечают как
// обычно — кроме «нет связи». Ответ без значения отдаёт запрос обычной ручке.
export function faultHandlers(scenario: ScenarioName) {
  switch (scenario) {
    case 'loading-initial':
      return [http.get('/api/projects*', () => delay('infinite'))]
    case 'error-load':
      return [http.get('/api/projects*', failure)]
    case 'offline':
      return [http.all('/api/*', () => HttpResponse.error())]
    case 'error-action':
      return [
        http.all('/api/projects*', ({ request }) =>
          request.method === 'GET' ? undefined : failure(),
        ),
      ]
    default:
      return []
  }
}
