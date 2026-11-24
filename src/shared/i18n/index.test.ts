import { activateLocale, DEFAULT_LOCALE, i18n, initI18n, SUPPORTED_LOCALES } from './index'

const catalogs = import.meta.glob<{ messages: Record<string, string> }>('./locales/*.ts', {
  eager: true,
})
const keysOf = (locale: string) =>
  Object.keys(catalogs[`./locales/${locale}.ts`]?.messages ?? {}).sort()

describe('i18n', () => {
  it('initI18n активирует локаль по умолчанию', async () => {
    await initI18n()

    expect(i18n.locale).toBe(DEFAULT_LOCALE)
    expect(i18n._('hello')).toBe('Привет, мир')
  })

  it('activateLocale грузит каталог своей локали', async () => {
    await activateLocale('en')
    expect(i18n.locale).toBe('en')
    expect(i18n._('hello')).toBe('Hello, world')

    await activateLocale('ru')
    expect(i18n._('hello')).toBe('Привет, мир')
  })

  it('у каждой локали есть каталог с теми же ключами, что у локали по умолчанию', () => {
    expect(Object.keys(catalogs).sort()).toEqual(
      SUPPORTED_LOCALES.map((l) => `./locales/${l}.ts`).sort(),
    )
    expect(keysOf(DEFAULT_LOCALE).length).toBeGreaterThan(0)
    for (const locale of SUPPORTED_LOCALES) {
      expect(keysOf(locale), `ключи каталога ${locale}`).toEqual(keysOf(DEFAULT_LOCALE))
    }
  })
})
