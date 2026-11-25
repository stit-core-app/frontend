// Запрос без обработчика роняет свой тест — посреди файла, с подменёнными таймерами и в последнем тесте;
// соседний тест зелёный.
import { setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

it('запрос без обработчика посреди файла роняет свой тест', () => {
  void fetch('/api/v1/stats')
  expect(1).toBe(1)
})

it('следующий тест зелёный', () => {
  expect(1).toBe(1)
})

it('с подменёнными таймерами запрос без обработчика роняет свой тест', () => {
  vi.useFakeTimers()
  void fetch('/api/v1/stats?fake')
  expect(1).toBe(1)
  vi.useRealTimers()
})

it('запрос без обработчика в последнем тесте файла роняет его', () => {
  void fetch('/api/v1/last')
  expect(1).toBe(1)
})
