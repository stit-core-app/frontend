const STORAGE_KEY = 'app.theme.v1'

// Store читает localStorage при создании: кейс с сохранёнными предпочтениями грузит модуль заново.
async function loadStore() {
  vi.resetModules()
  return (await import('./store')).useThemeStore
}

beforeEach(() => localStorage.clear())

describe('useThemeStore', () => {
  it('по умолчанию — светлая схема и русский язык', async () => {
    const store = await loadStore()
    expect(store.getState()).toMatchObject({ scheme: 'light', locale: 'ru' })
  })

  it('setScheme и setLocale меняют состояние и пишут его в localStorage под ключом app.theme.v1', async () => {
    const store = await loadStore()

    store.getState().setScheme('dark')
    store.getState().setLocale('en')

    expect(store.getState()).toMatchObject({ scheme: 'dark', locale: 'en' })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { scheme: 'dark', locale: 'en' },
    })
  })

  it('поднимает сохранённые предпочтения при старте', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { scheme: 'dark', locale: 'en' }, version: 0 }),
    )

    const store = await loadStore()

    expect(store.getState()).toMatchObject({ scheme: 'dark', locale: 'en' })
  })
})
