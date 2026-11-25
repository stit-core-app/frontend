import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import testingLibrary from 'eslint-plugin-testing-library'
import tseslint from 'typescript-eslint'

// Граница линтеров: синтаксические правила судит Biome (biome.jsonc), здесь — правила с типами,
// правила компилятора React и то, чего у Biome нет: директивы в комментариях, подпись элемента
// управления, testing-library, мёртвое присваивание и регулярное выражение, которое не разбирается.
// Одно правило — один судья: набор, в котором есть правила Biome, сюда не подключается.

// Директиву Biome и покрытия правило узнаёт так же, как сами инструменты: в любом месте комментария,
// в JSDoc-форме, через любой пробельный символ между словами, а `start` и `stop` покрытия — в любой
// строке исходника, и в строковом литерале тоже: так их ищет ast-v8-to-istanbul. Комментарий до
// первого и после последнего токена файла плагину GritQL не виден, поэтому правило здесь, а не в
// biome-plugins/.
const suppression = /biome-ignore|(?:istanbul|[cv]8|node:coverage)\s+ignore/
const coverageRange = /(?:istanbul|[cv]8|node:coverage)\s+ignore\s+(?:start|stop)(?=\W|$)/
const noSuppression = {
  meta: {
    type: 'problem',
    messages: {
      found:
        'Подавление в коде не действует: исключение из правила — блок biome.jsonc, из покрытия — exclude в vitest.config.ts, с причиной.',
    },
  },
  create: (context) => ({
    Program() {
      const reported = new Set()
      for (const comment of context.sourceCode.getAllComments()) {
        if (!suppression.test(comment.value)) continue
        context.report({ loc: comment.loc, messageId: 'found' })
        for (let line = comment.loc.start.line; line <= comment.loc.end.line; line += 1) {
          reported.add(line)
        }
      }
      context.sourceCode.lines.forEach((text, index) => {
        const line = index + 1
        if (coverageRange.test(text) && !reported.has(line)) {
          context.report({ loc: { line, column: 0 }, messageId: 'found' })
        }
      })
    },
  }),
}

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
      'src/app/router/routeTree.gen.ts',
      'public/mockServiceWorker.js',
      'public/config.js',
      '.gate-fixtures',
    ],
  },
  // Правило выключается только блоком этого файла — с причиной. Комментарий-директива в коде не
  // действует, а её предупреждение роняет `pnpm lint` (`--max-warnings 0`).
  { linterOptions: { noInlineConfig: true } },
  ...tseslint.configs.recommendedTypeCheckedOnly,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
      local: { rules: { 'no-suppression': noSuppression } },
    },
    rules: {
      // Синтаксическую часть набора typescript-eslint судит Biome: noVar, useConst, noArguments,
      // useSpreadOverApply.
      'no-var': 'off',
      'prefer-const': 'off',
      'prefer-rest-params': 'off',
      'prefer-spread': 'off',
      // Правила компилятора React (purity, immutability, refs, …) — recommended у react-hooks@7. Порядок хуков
      // и зависимости эффекта судит Biome: useHookAtTopLevel, useExhaustiveDependencies.
      ...reactHooks.configs.recommended.rules,
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
      // Синтаксические правила, которых у Biome нет: присваивание, которое никто не читает, и регулярное
      // выражение, которое не разбирается.
      'no-useless-assignment': 'error',
      'no-invalid-regexp': 'error',
      // Подавление в коде — ошибка: директивы TypeScript всех форм и директивы Biome и покрытия.
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      'local/no-suppression': 'error',
      // Кнопка и ссылка без доступного имени (иконка без подписи) — ошибка: экранный диктор их не назовёт.
      // Набор — strict-вариант jsx-a11y; у Biome такого правила нет.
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
    files: ['src/**/*.test.{ts,tsx}'],
    plugins: { 'testing-library': testingLibrary },
    rules: {
      ...testingLibrary.configs.react.rules,
    },
  },
  {
    // JS вне ts-программы (конфиги, скрипты) — без type-aware правил.
    files: ['**/*.{js,jsx,mjs,cjs}'],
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
    files: ['*.config.{ts,js}', 'vite.config.ts', 'vitest.config.ts'],
    rules: {
      // Конфиги стыкуются с нестрого типизированными плагинами (steiger и т.п.).
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
)
