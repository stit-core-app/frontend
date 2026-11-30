const STORAGE_KEY = 'app.shell.v1'
const lastMap = { project: 'klinika', map: 'zapis-k-vrachu' }

// Store читает localStorage при создании: кейс с сохранённым выбором грузит модуль заново.
async function loadStore() {
  vi.resetModules()
  return (await import('./store')).useShellStore
}

beforeEach(() => localStorage.clear())

describe('useShellStore', () => {
  it('по умолчанию левая панель — полоской, последней карты нет', async () => {
    const store = await loadStore()
    expect(store.getState()).toMatchObject({ navWide: false, lastMap: null })
  })

  it('действия меняют состояние и пишут его в localStorage под ключом app.shell.v1', async () => {
    const store = await loadStore()

    store.getState().toggleNav()
    store.getState().rememberMap(lastMap)

    expect(store.getState()).toMatchObject({ navWide: true, lastMap })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { navWide: true, lastMap },
    })

    store.getState().toggleNav()
    expect(store.getState().navWide).toBe(false)
  })

  it('поднимает сохранённый выбор при старте', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { navWide: true, lastMap }, version: 0 }),
    )

    const store = await loadStore()

    expect(store.getState()).toMatchObject({ navWide: true, lastMap })
  })
})
