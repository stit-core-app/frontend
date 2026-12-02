import { getResponse, type RequestHandler } from 'msw'
import { db } from './db'
import { startMockWorker, switchScenario } from './index'

const config = vi.hoisted(() => ({ MOCK_SCENARIO: 'populated', MOCK_DEVTOOLS: false }))
const worker = vi.hoisted(() => ({ start: vi.fn(() => Promise.resolve()), resetHandlers: vi.fn() }))
const browser = vi.hoisted(() => ({
  setupWorker: vi.fn((..._handlers: RequestHandler[]) => worker),
}))

vi.mock('@/shared/config', () => ({ runtimeConfig: config }))
vi.mock('msw/browser', () => browser)

// Код ответа ручек, с которыми стартовал worker, на запрос кабинета.
async function workerStatus(path: string) {
  const handlers = browser.setupWorker.mock.calls[0] ?? []
  return (await getResponse(handlers, new Request(new URL(path, location.href))))?.status
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  localStorage.clear()
  document.body.replaceChildren()
  config.MOCK_SCENARIO = 'populated'
  config.MOCK_DEVTOOLS = false
})
afterEach(() => vi.useRealTimers())

describe('startMockWorker', () => {
  it('без снимка сеет сценарий из конфига и стартует worker с обходом чужих запросов', async () => {
    await startMockWorker()

    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    // Worker отвечает ручками mock-слоя на данных сценария: учётная запись вошедшего — из базы.
    expect(await workerStatus('/api/users/me')).toBe(200)
    expect(worker.start).toHaveBeenCalledWith({
      onUnhandledRequest: 'bypass',
      serviceWorker: { url: '/mockServiceWorker.js' },
    })
    expect(document.getElementById('mock-devtools')).toBeNull()
  })

  it('со снимком берёт данные из него, а не из сценария, и каждые 2 секунды сохраняет базу', async () => {
    await startMockWorker()
    db.map.deleteMany({ where: { map: { equals: 'kak-rabotat' } } })
    vi.advanceTimersByTime(2000)
    expect(JSON.parse(localStorage.getItem('app.mock.db.v5') ?? '{}')).toHaveProperty(
      'maps.length',
      3,
    )

    // Перезагрузка страницы: база в памяти пуста.
    db.user.deleteMany({ where: {} })
    db.session.deleteMany({ where: {} })
    db.project.deleteMany({ where: {} })
    db.map.deleteMany({ where: {} })
    await startMockWorker()

    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    expect([db.project.count(), db.map.count()]).toEqual([2, 3])
  })

  it('сценарий из конфига задаёт и сбои ответов: error-load — 500 на чтение проектов, учётная запись — нет', async () => {
    config.MOCK_SCENARIO = 'error-load'

    await startMockWorker()

    expect(await workerStatus('/api/users/me')).toBe(200)
    expect(await workerStatus('/api/projects')).toBe(500)
  })

  it('с MOCK_DEVTOOLS показывает панель; выбор сценария пересеивает базу и перезагружает страницу', async () => {
    config.MOCK_DEVTOOLS = true
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined)

    await startMockWorker()
    const panel = document.getElementById('mock-devtools')
    const select = panel?.querySelector('select')
    // Текущий сценарий в списке не сверяется: happy-dom теряет selected, выставленный до append.
    expect([...(select?.options ?? [])].map((o) => o.value)).toEqual([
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
    ])

    if (select) {
      select.value = 'populated'
      select.dispatchEvent(new Event('change'))
    }
    // Сценарий из панели — со входом, как без опции везде.
    expect([db.user.count(), db.session.count()]).toEqual([1, 1])
    expect(worker.resetHandlers).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)

    panel?.querySelector('button')?.click()
    expect(localStorage.getItem('app.mock.db.v5')).toBeNull()
    expect(reload).toHaveBeenCalledTimes(2)
    reload.mockRestore()
  })

  it('повторный старт не дублирует панель', async () => {
    config.MOCK_DEVTOOLS = true

    await startMockWorker()
    await startMockWorker()

    expect(document.querySelectorAll('#mock-devtools')).toHaveLength(1)
  })
})

describe('switchScenario', () => {
  it('пересеивает базу и сохраняет снимок', async () => {
    await startMockWorker()

    switchScenario('empty')

    expect([db.user.count(), db.project.count()]).toEqual([1, 0])
    expect(JSON.parse(localStorage.getItem('app.mock.db.v5') ?? '{}')).toMatchObject({
      projects: [],
    })
  })
})
