# Профиль репо для /plan — spa-frontend-template

- **Роль:** сервис — React SPA (`<org>/frontend`). Работа приходит из корня проекта — задачей или
  фазой программы хаба `<org>/infra` (`parent: infra:<slug>`) — или прямым заходом. Итог — образ в
  registry (`/release`); выкатка тега — только из хаба (`make bump`).
- **Маршрут задачи:** таблицы «Маршрут задачи» нет — `CLAUDE.md` § Точка входа («Planning-first»):
  содержательное изменение (новая возможность, рефакторинг, смена контракта или схемы, работа на
  несколько коммитов, всё, что задевает безопасность) — план; truly-atomic правка и багфикс — без
  плана.
- **Гейт перед «готово»:** `pnpm check` (состав — `CLAUDE.md` § Гейт).
- **Проверка планов:** `pnpm plan:check` — первый шаг `pnpm check`, поэтому и pre-push;
  pre-commit проверяет, когда меняется `.claude/plans/`.
- **Сводка планов:** `pnpm plan:check --summary` — её же показывает `/smartdev`.
- **Коммит плана без кода:** `meta(plan): …` — типы коммитов держит commitlint
  (`.commitlintrc.cjs`, хук `commit-msg`).
- **Типовые проверки шагов:** `pnpm vitest run <путь>` → passed · `pnpm test` → passed ·
  `pnpm mutate <id> …` → убиты · `pnpm steiger` → без нарушений · `pnpm build` → собрано ·
  `pnpm test:e2e` → passed · `pnpm check` → зелёный.
- **Показ результата:** экран в браузере на моках — `pnpm dev` → http://localhost:5173, в отчёте —
  адрес экрана и сценарий моков.
- **Handoff:** в хаб `<org>/infra` — новый образ и новые runtime-ключи env: блок INFRA HANDOFF
  печатает `pnpm release` (skill `/release`), под ним — разделы `## Handoff` активных планов; в
  `<org>/strategy` — расхождение с FSD-картой (карта правится только там, её скиллами).
  Накопителя-файла нет: недоставленное при закрытии плана — в бэклог или новый план.
- **Разбор падений:** отдельного скилла нет — сначала тест, который воспроизводит поломку, потом
  фикс (rule `tests-pipeline`).
- **До плана выясни:**
  - какая stable-запись FSD-карты (`<org>/strategy`, `docs/projects/<slug>/fsd/<surface>/`)
    описывает задачу; нет записи — это работа strategy (`/fsd-deep-dive`), а не этого репо;
  - какие слои FSD затронуты и не нужен ли подъём в `entities`/`shared` вместо cross-feature;
  - контракт API: схемы Zod в `entities/<name>/model/schema.ts` и сценарии MSW для mock-режима;
  - новая зависимость — запись в `docs/stack/dependencies.md`; правки `docker/*`, `.npmrc` и
    runtime config согласуй с пользователем;
  - env: build-time (`VITE_*`) или runtime (`window.__APP_CONFIG__`); секретов во фронте нет;
  - i18n (Lingui), доступность (axe в компонент-тестах), бюджет размера (`pnpm size`).
