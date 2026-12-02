import '@testing-library/jest-dom/vitest'
import { initI18n } from '@/shared/i18n'

// Строки интерфейса — по ключам реестра: каталог ru загружен до тестов, как в кабинете до первого рендера.
await initI18n()
