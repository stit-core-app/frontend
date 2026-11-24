import { db } from './db'
import { startMockWorker, switchScenario } from './index'

const config = vi.hoisted(() => ({ MOCK_SCENARIO: 'authenticated', MOCK_DEVTOOLS: false }))
const worker = vi.hoisted(() => ({ start: vi.fn(() => Promise.resolve()), resetHandlers: vi.fn() }))
const browser = vi.hoisted(() => ({ setupWorker: vi.fn((..._handlers: unknown[]) => worker) }))

vi.mock('@/shared/config', () => ({ runtimeConfig: config }))
vi.mock('msw/browser', () => browser)

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  localStorage.clear()
  document.body.replaceChildren()
  config.MOCK_SCENARIO = 'authenticated'
  config.MOCK_DEVTOOLS = false
})
afterEach(() => vi.useRealTimers())

describe('startMockWorker', () => {
  it('без снимка сеет сценарий из конфига и стартует worker с обходом чужих запросов', async () => {
    await startMockWorker()

    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([1, 1, 3])
    // Восемь — все ручки эталона: вход, выход, сессия, профиль и четыре ручки задач.
    expect(browser.setupWorker.mock.calls[0]).toHaveLength(8)
    expect(worker.start).toHaveBeenCalledWith({
      onUnhandledRequest: 'bypass',
      serviceWorker: { url: '/mockServiceWorker.js' },
    })
    expect(document.getElementById('mock-devtools')).toBeNull()
  })

  it('со снимком берёт данные из него, а не из сценария, и каждые 2 секунды сохраняет базу', async () => {
    await startMockWorker()
    db.todo.deleteMany({ where: {} })
    vi.advanceTimersByTime(2000)
    expect(JSON.parse(localStorage.getItem('app.mock.db.v1') ?? '{}')).toMatchObject({ todos: [] })

    db.user.deleteMany({ where: {} })
    db.session.deleteMany({ where: {} })
    await startMockWorker()

    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([1, 1, 0])
  })

  it('сценарий error — один обработчик на все ручки', async () => {
    config.MOCK_SCENARIO = 'error'

    await startMockWorker()

    expect(browser.setupWorker.mock.calls[0]).toHaveLength(1)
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
      'authenticated',
      'error',
    ])

    if (select) {
      select.value = 'populated'
      select.dispatchEvent(new Event('change'))
    }
    expect([db.user.count(), db.session.count(), db.todo.count()]).toEqual([6, 0, 5])
    expect(worker.resetHandlers).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)

    panel?.querySelector('button')?.click()
    expect(localStorage.getItem('app.mock.db.v1')).toBeNull()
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

    expect(db.user.count()).toBe(0)
    expect(JSON.parse(localStorage.getItem('app.mock.db.v1') ?? '{}')).toMatchObject({ users: [] })
  })
})
