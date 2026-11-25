import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig({ mode: 'test', command: 'serve' }),
  defineConfig({
    test: {
      globals: true,
      // `.only`, забытый в тесте, молча выключил бы остальные тесты файла — это ошибка прогона.
      allowOnly: false,
      environment: './vitest.environment.ts',
      setupFiles: ['./vitest.setup.ts'],
      // Тест без единой проверки зелёный всегда — он обязан что-то утверждать.
      expect: { requireAssertions: true },
      coverage: {
        provider: 'v8',
        // Весь код кабинета вместе с mock-слоем: файл без тестов виден строкой с нулём.
        include: ['src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
        // Исключения — поштучно и с причиной; тестовые файлы Vitest исключает сам.
        exclude: [
          // Сгенерированное дерево маршрутов.
          'src/app/router/routeTree.gen.ts',
          // Вход: top-level await bootstrap и createRoot исполняет только браузер — его держит e2e.
          'src/app/main.tsx',
          // Опора тестов, а не код кабинета.
          'src/**/testing/**',
        ],
        reporter: [['text', { skipFull: true }]],
        // Храповик (rule tests-pipeline): факт, округлённый вниз, но не выше 99.
        thresholds: { statements: 99, branches: 96, functions: 99, lines: 99 },
      },
      include: ['src/**/*.test.{ts,tsx}'],
      exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    },
  }),
)
