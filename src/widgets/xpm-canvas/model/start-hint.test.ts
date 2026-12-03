const STORAGE_KEY = 'app.start-hint.v1'

// Store читает localStorage при создании: кейс с сохранённым выбором грузит модуль заново.
async function loadStore() {
  vi.resetModules()
  return (await import('./start-hint')).useStartHint
}

beforeEach(() => localStorage.clear())

afterEach(() => vi.restoreAllMocks())

describe('useStartHint', () => {
  it('по умолчанию подсказка не закрыта', async () => {
    const store = await loadStore()
    expect(store.getState().closed).toBe(false)
  })

  it('крестик закрывает её и пишет это в localStorage под ключом app.start-hint.v1', async () => {
    const store = await loadStore()

    store.getState().close()

    expect(store.getState().closed).toBe(true)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { closed: true },
    })
  })

  it('закрытую браузер помнит: при старте она закрыта', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { closed: true }, version: 0 }))

    const store = await loadStore()

    expect(store.getState().closed).toBe(true)
  })

  it('хранилище не читается — подсказка видна; не пишется — закрыта до перезагрузки, без ошибки', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('закрыто', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('полно', 'QuotaExceededError')
    })
    const store = await loadStore()
    expect(store.getState().closed).toBe(false)

    expect(() => store.getState().close()).not.toThrow()
    expect(store.getState().closed).toBe(true)
  })
})
