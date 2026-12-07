# Вклад в `stit-core-app/frontend`

Этот репозиторий — веб-кабинет единого приложения `stit-core-app` для четырёх авторских методов stit, построенный на
шаблоне [`spa-frontend-template`](https://github.com/stit-core/spa-frontend-template).

## С чего начать

- Прочитай [`CLAUDE.md`](CLAUDE.md) (ядро + роутер для людей и ИИ-агентов) и [`docs/README.md`](docs/README.md) (карта
  документации); архитектура FSD и слои — [`docs/reference/architecture.md`](docs/reference/architecture.md).
- Подними окружение разработки (Node.js 24 из `.nvmrc`, `pnpm` 10):

  ```bash
  nvm use && corepack enable && corepack prepare pnpm@10 --activate
  pnpm install                             # зависимости и git-хуки lefthook
  pnpm exec playwright install chromium    # браузер смоука — шаг гейта pnpm check
  pnpm dev                                 # MSW mock-режим → http://localhost:5173
  ```

## Принципы

- **Проектирование первично.** Изменения экранов, текстов интерфейса, токенов дизайн-системы и FSD-карты сначала
  оформляются в `stit-core-app/strategy` (`docs/projects/app/`), а затем реализуются в коде кабинета.
- **FSD строго нисходяще** — `app → pages → widgets → features → entities → shared`. Между слайсами одного слоя импорт
  запрещён; только вниз через явный public API (`index.ts`, без `export *`). Держит Steiger, реэкспорт мимо своего
  каталога — плагин Biome.
- **UI-компоненты пишутся в проекте** на собственном токен-слое (`src/app/styles/index.css`, тема одна — тёмная),
  вендорные UI-киты не подключаются (правило `shared-ui`).
- **Секреты не в бандле.** Сессия живёт в httpOnly-cookie на стороне бэкенда; в `import.meta.env.VITE_*` — только
  публичные не-секретные флаги (правило `env-local`).
- **Дотошность и forward-only.** Проверяй живой рантайм, граничные режимы и доступность (`axe`); при замене решения
  удаляй старый код, стили и устаревшие блоки мутаций тем же коммитом. Тексты описывают только текущее устройство.

## Issue и Pull Request

- **Issue** — для багов и предложений: что наблюдается, как воспроизвести, ожидаемое поведение.
- **PR** — заведи ветку от `main`, открой pull request с ясным описанием «зачем». Держи PR сфокусированным и не
  подмешивай несвязанные правки.
- Правка `docker/*`, `.npmrc`, `package.json#dependencies` или FSD-структуры — обоснуй в PR отдельно.

## Перед коммитом и PR

```bash
pnpm check    # полный гейт: состав — CLAUDE.md § Гейт
```

Зелёный `pnpm check` обязателен (его же гоняет `pre-push` на пушимом коммите в свежей рабочей копии).

- **Conventional Commits** (`commitlint`): `<type>(<scope>)?: <subject>`, subject ≤ 72, строки тела ≤ 100.
  Типы: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `meta`, `perf`, `style`.

## Стиль кода

**Biome formatter** + **ESLint flat config** обязательны, **TypeScript strict** (без `as any`, ответы API разбираются
схемами Zod). Inline-подавлений в коде нет: исключение из правила — блок `biome.jsonc` или `eslint.config.js` с
причиной (`CLAUDE.md` § Стиль кода). React Compiler (`compilationMode: 'infer'`) компилирует компоненты и хуки без
ручных `useMemo`/`useCallback`/`memo`. Комментарии — только когда WHY неочевидно.

## Лицензия

Отправляя изменения, вы соглашаетесь, что вклад распространяется под лицензией **Apache-2.0** (см. [`LICENSE`](LICENSE)).
