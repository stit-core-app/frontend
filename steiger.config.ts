import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

// Правила recommended — ошибки: у Steiger предупреждение не роняет гейт, поэтому правило либо error, либо off.
export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Слайсы эталона — учебные образцы с одной ссылкой каждый: правило ругало бы их по природе.
    rules: { 'fsd/insignificant-slice': 'off' },
  },
  {
    // Сгенерированное дерево маршрутов: его форму задаёт генератор роутера, а не FSD.
    files: ['src/app/router/routeTree.gen.ts'],
    rules: { 'fsd/public-api': 'off' },
  },
  {
    // TanStack file-based routing: index.tsx — это route '/', а не public API слоя.
    files: ['src/pages/index.tsx'],
    rules: { 'fsd/no-layer-public-api': 'off' },
  },
  {
    // Bootstrap: dynamic import mock-подсистемы мимо index — осознанно,
    // чтобы MSW не попадал в prod-граф модулей.
    files: ['src/app/init.ts'],
    rules: { 'fsd/no-public-api-sidestep': 'off' },
  },
  {
    // 'providers' — устоявшееся имя сегмента app-слоя в FSD-практике.
    files: ['src/app/**'],
    rules: { 'fsd/segments-by-purpose': 'off' },
  },
])
