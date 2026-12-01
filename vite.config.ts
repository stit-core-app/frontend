import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { analyzer } from 'vite-bundle-analyzer'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_API_TARGET ?? 'http://localhost:8080'
  // Тесты идут без компилятора: он дописывает в компоненты кеш мемоизации — выражения и ветки,
  // которых нет в исходнике, и счёт покрытия теряет смысл. Код с компилятором держит e2e.
  const isTest = mode === 'test'

  return {
    plugins: [
      // Дерево маршрутов пишут dev-сервер и `pnpm gen`; сборка и тесты берут его из репо, свежесть
      // сверяет шаг гейта gen:check. Опции генератора — только tsr.config.json.
      command === 'serve' && !isTest && tanstackRouter(),
      react(
        isTest
          ? {}
          : {
              babel: {
                // infer: компилируются все компоненты/хуки; режим 'all' ломает
                // обычные функции (useMemoCache вне рендера, напр. в тест-хелперах).
                plugins: [['babel-plugin-react-compiler', { compilationMode: 'infer' }]],
              },
            },
      ),
      tailwindcss(),
      mode === 'analyze' && analyzer(),
    ].filter(Boolean),

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },

    server: {
      port: 5173,
      ...(env.VITE_API_MODE === 'real' && {
        proxy: {
          '/api': {
            target: apiTarget,
            changeOrigin: true,
            secure: false,
          },
        },
      }),
    },

    build: {
      target: 'es2024',
      sourcemap: true,
      // mock-чанк (MSW + @mswjs/data + faker) ~1.1MB — lazy, в prod не грузится.
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          // Rolldown-нарезка вендоров; бюджеты — .size-limit.cjs.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
              {
                name: 'router',
                test: /node_modules[\\/]@tanstack[\\/](?:react-router|router-core|history)/,
              },
              { name: 'query', test: /node_modules[\\/]@tanstack[\\/](?:react-query|query-core)/ },
              // Код, который нужен и сразу, и ленивому экрану, сборщик выносит в отдельный чанк и называет его по
              // одному из модулей — такого имени бюджет не знает. Здесь он весь в одном чанке с именем из бюджета.
              { name: 'preload-helper', tags: ['$initial'], minShareCount: 2 },
            ],
          },
        },
      },
    },
  }
})
