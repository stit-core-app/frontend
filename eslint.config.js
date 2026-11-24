import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import testingLibrary from 'eslint-plugin-testing-library'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
      'src/app/router/routeTree.gen.ts',
      'public/mockServiceWorker.js',
      'public/config.js',
    ],
  },
  // Правило выключается только блоком этого файла — с причиной. Комментарий-директива в коде не
  // действует, а её предупреждение роняет `pnpm lint` (`--max-warnings 0`).
  { linterOptions: { noInlineConfig: true } },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
      'testing-library': testingLibrary,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      // recommended у react-hooks@7 включает compiler-powered правила
      // (purity, immutability, refs, …) — отдельный плагин компилятора не нужен.
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // any судит Biome noExplicitAny: одно правило — один судья.
      '@typescript-eslint/no-explicit-any': 'off',
      // Подавление в коде — ошибка: директивы TypeScript, Biome и покрытия. Комментарии GritQL-плагинам
      // Biome не видны, поэтому его директивы судит это правило — в любом месте комментария: Biome и
      // покрытие читают и JSDoc-форму, а начало и конец участка покрытие ищет посреди строки.
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      'no-warning-comments': [
        'error',
        {
          terms: [
            'biome-ignore',
            'v8 ignore',
            'c8 ignore',
            'istanbul ignore',
            'node:coverage ignore',
          ],
          location: 'anywhere',
        },
      ],
      // Кнопка и ссылка без доступного имени (иконка без подписи) — ошибка: экранный диктор их не назовёт.
      // Набор — strict-вариант jsx-a11y.
      'jsx-a11y/control-has-associated-label': [
        'error',
        {
          ignoreElements: ['audio', 'canvas', 'embed', 'input', 'textarea', 'tr', 'video'],
          ignoreRoles: [
            'grid',
            'listbox',
            'menu',
            'menubar',
            'radiogroup',
            'row',
            'tablist',
            'toolbar',
            'tree',
            'treegrid',
          ],
          includeRoles: ['alert', 'dialog'],
        },
      ],
    },
  },
  {
    // Код кабинета: ответ API и чужой ввод разбираются схемой, а не приводятся к типу. Mock-слой — заглушка
    // сервера: тело запроса и снимок базы он берёт как есть; тесты собирают фикстуры приведением.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/**/testing/**', 'src/shared/api/mock/**'],
    rules: {
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
    },
  },
  {
    // Только vitest-тесты: e2e (Playwright) — не testing-library.
    files: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}'],
    plugins: { 'testing-library': testingLibrary },
    rules: {
      ...testingLibrary.configs.react.rules,
    },
  },
  {
    // JS вне ts-программы (конфиги, скрипты) — без type-aware правил.
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // throw redirect() — идиома TanStack Router в guard'ах/loader'ах.
    files: ['src/pages/**/*.tsx'],
    rules: {
      '@typescript-eslint/only-throw-error': 'off',
    },
  },
  {
    // Конфиги, скрипты и дым идут в Node: глобалы Node видны только им.
    files: ['*.{js,mjs,cjs,ts}', 'scripts/**', 'e2e/**'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['*.config.{ts,js}', 'vite.config.ts', 'vitest.config.ts'],
    rules: {
      // Конфиги стыкуются с нестрого типизированными плагинами (steiger и т.п.).
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
)
