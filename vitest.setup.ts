import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import { initI18n } from '@/shared/i18n'

// Строки интерфейса — по ключам реестра: каталог ru загружен до тестов, как в кабинете до первого рендера.
await initI18n()

// Экран кабинета целиком — маршрут, данные и холст — под нагрузкой машины открывается дольше секунды ожидания по
// умолчанию; три секунды ловят зависшее ожидание и не роняют медленную, но верную отрисовку.
configure({ asyncUtilTimeout: 3000 })
