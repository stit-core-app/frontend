import { i18n, type Messages } from '@lingui/core'
import { z } from 'zod/mini'
import type ru from './locales/ru.json'
import type { ahead } from './locales/ru-ahead'

// Локаль одна — ru: колонки другого языка в реестре текстов нет.
const SUPPORTED_LOCALES = ['ru'] as const
type Locale = (typeof SUPPORTED_LOCALES)[number]

const DEFAULT_LOCALE: Locale = 'ru'

// Каталог реестра — производный ru.json (scripts/texts.mjs): строка — скомпилированный ICU Lingui из текста,
// подстановки [имя] и выбора [имя, тип, ветки]. Типа строки JSON не несёт — его даёт схема.
const CatalogSchema = z.record(
  z.string(),
  z.array(
    z.union([
      z.string(),
      z.tuple([z.string()]),
      z.tuple([
        z.string(),
        z.enum(['plural', 'select', 'selectordinal']),
        z.record(z.string(), z.unknown()),
      ]),
    ]),
  ),
)

// Каталог подгружается лениво — в начальную загрузку он не входит. Реестр и дополнение к нему — одним каталогом.
const catalogLoaders: Record<Locale, () => Promise<{ messages: Messages }>> = {
  ru: async () => {
    const [registry, extra] = await Promise.all([
      import('./locales/ru.json'),
      import('./locales/ru-ahead'),
    ])
    return { messages: { ...CatalogSchema.parse(registry.default), ...extra.ahead } }
  },
}

export async function activateLocale(locale: Locale): Promise<void> {
  const { messages } = await catalogLoaders[locale]()
  i18n.load(locale, messages)
  i18n.activate(locale)
}

export async function initI18n(locale: Locale = DEFAULT_LOCALE): Promise<void> {
  await activateLocale(locale)
}

// Ключ реестра текстов strategy: строки, которой нет в реестре, проверка типов не пропустит.
export type TextKey = keyof typeof ru | keyof typeof ahead

// Строка интерфейса по ключу реестра; values — подстановки и выбор ветки ICU (plural, select).
export function t(key: TextKey, values?: Record<string, unknown>): string {
  return i18n._(key, values)
}

export type { Locale }
export { DEFAULT_LOCALE, i18n, SUPPORTED_LOCALES }
