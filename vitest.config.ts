import { defineConfig, mergeConfig } from 'vitest/config'
import type { Reporter } from 'vitest/node'
import viteConfig from './vite.config.ts'

// Тест, который не идёт или ждёт падения, проходит зелёным и не проверяет ничего: пропуск и заглушка в любой форме —
// цепочка (`test.skip.each`), опция `{ skip: true }`, `ctx.skip()`, `skipIf` — и `.fails` в любой форме роняют
// прогон. Отбор по имени (`-t`) пропускает остальные тесты по замыслу: такой прогон не судится.
function everyTestChecks(): Reporter {
  let byName = false
  return {
    onInit(vitest) {
      byName = vitest.config.testNamePattern !== undefined
    },
    onTestRunEnd(modules) {
      if (byName) return
      const idle = modules.flatMap((module) =>
        [...module.children.allTests('skipped')].map(
          (test) => `${module.relativeModuleId} › ${test.fullName}`,
        ),
      )
      const inverted = modules.flatMap((module) =>
        [...module.children.allTests()]
          .filter((test) => test.options.fails === true)
          .map((test) => `${module.relativeModuleId} › ${test.fullName}`),
      )
      for (const test of idle) console.error(`Тест не идёт: ${test}`)
      for (const test of inverted) console.error(`Тест ждёт падения: ${test}`)
      if (idle.length > 0) {
        console.error('Пропуск и заглушка не проверяют ничего: напиши проверку или убери тест.')
      }
      if (inverted.length > 0) {
        console.error('.fails зелёный, пока проверка падает: напиши проверку, которая проходит.')
      }
      if (idle.length + inverted.length > 0) process.exitCode = 1
    },
  }
}

export default mergeConfig(
  viteConfig({ mode: 'test', command: 'serve' }),
  defineConfig({
    test: {
      globals: true,
      // `.only`, забытый в тесте, молча выключил бы остальные тесты файла — это ошибка прогона.
      allowOnly: false,
      environment: './vitest.environment.ts',
      setupFiles: ['./vitest.setup.ts'],
      reporters: ['default', everyTestChecks()],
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
