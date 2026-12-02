---
description: Тестовая дисциплина — где живут тесты, что покрывают, что в гейте.
paths: ["src/**/*.test.{ts,tsx}", "src/**/testing/**", "e2e/**", "vitest.*.ts", "scripts/mutate.mjs", "scripts/mutants.txt"]
---

# Тесты

## Расположение

- **Unit/component** — рядом с модулем в слайсе: `entities/todo/ui/todo-item.test.tsx`. Имя теста в `src/` —
  `*.test.ts(x)`: его берут Vitest и контур типов тестов; `*.spec.ts` — имя дыма Playwright в `e2e/`
- **Страницы и маршруты** — `src/app/router/routes.test.tsx`: тесту нужно дерево маршрутов из слоя `app`,
  а страница импортировать `app` не может
- **E2E** (Playwright) — `e2e/`, вне FSD-графа: браузерный дым по prod-сборке. Сервер теста
  (`e2e/fixtures.ts`) отдаёт `dist/` и `config.js`, как образ, — режим real, а на том же origin — `/api` из
  обработчиков и сценариев mock-слоя; база — в памяти сервера, порт даёт система. Сценарий выбирает тест —
  `api.scenario(…)`, сессию сценария браузер получает cookie; запрос к API без обработчика роняет тест.
  Запуск — `pnpm build && pnpm test:e2e`
- **Тестовые утилиты** — набор `@/shared/lib/testing` (`src/shared/lib/testing/`): mock-API, рендер с
  провайдерами, axe; `@/app/testing` — `renderApp(path)`: приложение целиком на адресе. Набор
  импортируют только тесты — в бандл он не попадает

## Что покрываем

У каждого вида кода — свой тест; образец лежит в эталоне (пути — от `src/`, кроме дыма `e2e/`).

| вид кода | что проверяет тест | чем | образец |
|---|---|---|---|
| схема Zod | valid и invalid, границы литералами, тексты ошибок | Vitest | `entities/todo/model/schema.test.ts`, `features/auth/model/schema.test.ts` |
| API-клиент | адрес, cookie сессии, CSRF, тело, коды → `ApiError`, 204, отмена | `msw/node`, свои обработчики | `shared/api/client.test.ts` |
| запрос и мутация | данные по контракту и ошибка разбора; оптимистичная запись, пока ответа нет; инвалидация; откат при ошибке | `renderHook` + `setupMockApi` | `entities/todo/api/queries.test.tsx`, `entities/session/api/queries.test.tsx` |
| компонент | роли и имена, колбэки с аргументами, варианты пропсов, axe | Testing Library | `entities/todo/ui/todo-item.test.tsx`, `entities/user/ui/user-card.test.tsx`, `shared/ui/page-header/page-header.test.tsx` |
| форма | ошибки полей и `aria-invalid`, запрос не уходит; успех — кеш и переход; отказ сервера — `role=alert`; ожидание ответа; axe | `userEvent` + `renderWithProviders` + `setupMockApi` | `features/auth/ui/login-form.test.tsx` |
| страница-маршрут, widget | охрана для гостя и вошедшего, данные, пустое состояние, основной сценарий, шапка, выход | `renderApp(path)` + `setupMockApi` | `app/router/routes.test.tsx` |
| store | значения по умолчанию, действия, ключ хранилища, подъём сохранённого | `vi.resetModules` | `features/theme/model/store.test.ts` |
| хук с эффектом | результат на DOM и в i18n — через компонент-обвязку | Testing Library | `features/theme/ui/theme-switcher.test.tsx` |
| конфиг | значения по умолчанию в dev и prod, приоритет источников, отказ с именем ключа | `vi.stubEnv`, `vi.resetModules` | `shared/config/index.test.ts` |
| i18n | локаль по умолчанию; строка по ключу реестра, подстановка, plural и select | Vitest | `shared/i18n/index.test.ts` |
| наблюдаемость | без DSN — тишина, с DSN — один `init` со средой и релизом | `vi.mock` пакета | `shared/observability/index.test.ts` |
| bootstrap, провайдеры, `App` | старт по режиму, настройки клиента запросов, сборка | `vi.mock` своих модулей | `app/init.test.ts`, `app/providers/providers.test.tsx`, `app/root.test.tsx` |
| mock-обработчики | контракт ручек, владелец данных, сценарии, снимок базы, старт worker | `fetch` сквозь MSW | `shared/api/mock/handlers.test.ts`, `index.test.ts`, `persist.test.ts` |
| `shared/lib` | чистая функция: вход → выход | Vitest | `shared/lib/cn.test.ts`, `shared/lib/invariant.test.ts` |
| путь пользователя | вход, охрана, данные после перезагрузки, выход, ошибка сервера; axe с контрастом на каждом экране | Playwright по prod-сборке + `api.scenario`; файл на экран — потоки не сталкиваются | `e2e/sign-in.spec.ts`, `e2e/shell.spec.ts` |

Тест пишется по смыслу — исход и контракт (что увидит пользователь, что уйдёт на сервер, что ляжет в
кеш), а не строки реализации: элементы ищутся по роли и имени, граница — литералом, а не константой
модуля под тестом. Багфикс начинается с теста, который воспроизводит поломку.

## A11y

- В компонент-тестах — `await expectNoA11yViolations(container)` из набора: axe-core по разметке
  компонента. Правило `color-contrast` в нём выключено: в happy-dom нет раскладки и вычисленных
  стилей — контраст судит браузер
- В дыме — `@axe-core/playwright` на каждой странице в светлой и тёмной схеме, с контрастом

## Покрытие

- Считает сам `pnpm test` (`vitest run --coverage`): объём — весь `src/` вместе с mock-слоем; в
  выводе — файлы с дырами и сводка, факт ниже порога роняет шаг `test`
- Исключения из объёма — сгенерированное дерево маршрутов, вход `main.tsx` и `**/testing/**`, каждое —
  строкой с причиной в `vitest.config.ts`. Код, который трудно покрыть, — повод для теста или для
  выноса логики в модуль без DOM, а не для исключения
- Пороги — храповик по statements, branches, functions и lines: факт, округлённый вниз, но не выше
  99 %. Выросло покрытие — пороги растут тем же коммитом; опускаются только вместе с удалением
  покрытого кода или сменой инструмента — с причиной в коммите и не ниже пола: 95 % строк, функций
  и выражений, 90 % веток
- Тесты идут без React Compiler и плагина роутера (`vite.config.ts`, режим `test`): компилятор
  дописывает в компоненты кеш мемоизации — выражения и ветки, которых нет в исходнике. Код с
  компилятором проверяет e2e
- Точечный прогон — `pnpm vitest run <путь>`: пороги считаются только по полному `pnpm test`
  (`pnpm test <путь>` краснеет на подмножестве)
- Новый модуль приходит со своим тестом, а не с исключением

## Мутации

Покрытие говорит, что код исполнялся, мутации — что тест заметит поломку. `pnpm mutate` (вне гейта) вносит
по одной правки «было → стало» из `scripts/mutants.txt`, гоняет шаг из строки `@` блока и возвращает файл байт
в байт: `unit` — Vitest без порогов покрытия, мутацию убивает упавший тест; `gate` — `check:gate`, мутацию
скрипта или конфига гейта убивает расхождение с `.gate-fixtures/expected.json`. Формат блока — шапка
`scripts/mutants.txt`: как у `mutants.txt` бэкенда, плюс строка `@`.

- Новая логика — ветвление, правило, перевод ошибки, запрос, охрана маршрута — приходит со своими блоками
  тем же коммитом, что код и тест; `pnpm mutate <id> …` до коммита — убиты
- Пока идёт `pnpm mutate`, файлы дерева не правят и не коммитят: внесённая мутация попала бы в правку.
  Обрывают прогон Ctrl-C — раннер возвращает файлы; SIGTERM одному `pnpm` оставляет раннер доживать прогон
- Правка кода под блоком правит и блок тем же коммитом: якоря «было» сверяет шаг гейта `mutate:check`
- Выжившая — пробел теста: тест, который её убивает, или строка `=` с причиной, если тесты не увидят её по
  построению (известная эквивалентная). Снятый блок и строка `=` ослабляют проверку, как пороги покрытия
- `pnpm mutate --strict` красный ещё и на устаревшем якоре, правке, которая не разбирается, и эквивалентной,
  которую тесты убили: спецификация, разошедшаяся с кодом, меряет меньше

## Gate

`pnpm test` — шаг гейта `pnpm check` (состав — `CLAUDE.md` § Гейт). Его роняют упавший тест,
забытый `.only` (`allowOnly: false`; ещё раньше — Biome `noFocusedTests` в `pnpm lint`), тест без единой
проверки (`requireAssertions`), тест, который не идёт, — пропуск и заглушка в любой форме: цепочка
(`test.skip.each`), опция `{ skip: true }`, `ctx.skip()`, `skipIf`, — и тест, который ждёт падения
(`.fails` в любой форме; репортёр `vitest.config.ts`, прогон с `-t` не судится), — и покрытие ниже порогов.
Дым `pnpm test:e2e` — шаг гейта после `build` и `size`, идёт
по их сборке; его роняют упавший сценарий, `test.only` (`forbidOnly`) и запрос к API без обработчика, а
`test.skip` и `test.fixme` — `pnpm lint` (плагин `biome-plugins/no-disabled-tests.grit`). Chromium
Playwright ставится один раз — быстрый старт `README.md`. Сами эти проверки держит `pnpm check:gate`:
фикстуры `.gate-fixtures/tests` прогоняет Vitest с конфигом репо.

## Mocks в тестах

Запрос в тесте проходит настоящий путь: `apiClient` → `fetch` → MSW в Node → обработчики и сценарии
mock-слоя — те же, что в mock-режиме приложения.

```ts
import { apiClient } from '@/shared/api'
import { db, HttpResponse, http, server, setScenario, setupMockApi } from '@/shared/lib/testing'

// На уровне файла: перед каждым тестом — чистая база в сценарии и обработчики mock-слоя.
setupMockApi('populated')

it('сбой сервера на запросе сессии — ошибка с кодом ответа', async () => {
  // Сменить сценарий посреди теста: тот же populated, но гостем.
  setScenario('populated', { signedIn: false })
  // Состояние «сервера» читается и правится через db.
  expect(db.session.count()).toBe(0)
  // Подменить ответ ручки на один тест.
  server.use(http.get('/api/v1/session', () => HttpResponse.json(null, { status: 500 })))
  await expect(apiClient.get('/v1/session')).rejects.toMatchObject({ status: 500 })
})
```

- Рецепт выше `pnpm check:gate` гоняет как тест — копией `.gate-fixtures/tests/recipe.test.ts`, которая
  обязана совпадать с блоком дословно
- Запрос без обработчика роняет свой тест: `setupMockApi` после теста бросает «Запрос без обработчика:
  <метод> <путь>» — даже если ошибку запроса проглотили Query или форма, а тест не дождался ответа
- Сценарии — закрытый список FSD-карты (`SCENARIOS` в `shared/api/mock/scenarios`): `populated` — рабочий день
  аналитика, `empty` — проектов нет, остальные — состояния экранов (`loading-initial`, `error-load`, `offline` и
  другие). Вход — опция `{ signedIn }`: сессия в базе и cookie в документе; без опции вошёл в каждом сценарии,
  гость — `{ signedIn: false }`. Псевдоним `authenticated` — тот же `populated`, временный: его снимут вместе с
  двумя тестами холста
- Сам `apiClient` проверяется на своих обработчиках (`setupServer` из `msw/node`): его тест не
  зависит от ручек mock-слоя, а запрос без ручки роняет проверку исхода вызова — образец
  `src/shared/api/client.test.ts`
- Окружение — `vitest.environment.ts`: DOM даёт happy-dom, сеть (`fetch`, `Request`, `Response`,
  `Headers`) — родная Node: MSW в Node рассчитан на родные классы, с классами happy-dom ответ
  обработчика не читается

## Что не делаем

- ❌ `vi.mock('@/shared/api')` вместо MSW: такой тест не видит ни пути, ни кода ответа, ни cookie
- ❌ Тесты внутри слайса, импортирующие из другого слайса напрямую — это
  нарушает FSD-границы и в production-коде, и в тестовом
- ❌ Snapshot-тесты целых страниц (ломкие, нечитаемые)
- ❌ Проверки CSS в unit-тестах — happy-dom не делает layout, а Tailwind-классы —
  деталь реализации
