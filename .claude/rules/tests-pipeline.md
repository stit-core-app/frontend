---
description: Тестовая дисциплина — где живут тесты, что покрывают, что в gate.
paths: ["src/**/*.test.{ts,tsx}", "src/**/*.spec.{ts,tsx}", "src/**/testing/**", "e2e/**", "vitest.*.ts"]
---

# Тесты

## Расположение

- **Unit/component** — рядом с модулем в слайсе: `entities/todo/ui/todo-item.test.tsx`
- **Страницы и маршруты** — `src/app/router/routes.test.tsx`: тесту нужно дерево маршрутов из слоя `app`,
  а файл рядом со страницей в `src/pages/` генератор роутера принял бы за маршрут
- **E2E** (Playwright) — отдельный `e2e/`, вне FSD-графа
- **Тестовые утилиты** — набор `@/shared/lib/testing` (`src/shared/lib/testing/`): mock-API, рендер с
  провайдерами, axe; `@/app/testing` — `renderApp(path)`: приложение целиком на адресе. Набор
  импортируют только тесты — в бандл он не попадает

## Что покрываем

У каждого вида кода — свой тест; образец лежит в эталоне (пути — от `src/`).

| вид кода | что проверяет тест | чем | образец |
|---|---|---|---|
| схема Zod | valid и invalid, границы литералами, тексты ошибок | Vitest | `entities/todo/model/schema.test.ts`, `features/auth/model/schema.test.ts` |
| API-клиент | адрес, cookie сессии, CSRF, тело, коды → `ApiError`, 204, отмена | `msw/node`, свои обработчики | `shared/api/client.test.ts` |
| запрос и мутация | данные по контракту и ошибка разбора; оптимистичная запись, пока ответа нет; инвалидация; откат при ошибке | `renderHook` + `setupMockApi` | `entities/todo/api/queries.test.tsx`, `entities/session/api/queries.test.tsx` |
| компонент | роли и имена, колбэки с аргументами, варианты пропсов, axe | Testing Library | `entities/todo/ui/todo-item.test.tsx`, `entities/user/ui/user-card.test.tsx`, `shared/ui/page-header/page-header.test.tsx` |
| форма | ошибки полей и `aria-invalid`, запрос не уходит; успех — кеш и переход; отказ сервера — `role=alert`; ожидание ответа; axe | `userEvent` + `renderWithProviders` + `setupMockApi` | `features/auth/ui/login-form.test.tsx`, `features/create-todo/ui/create-todo-form.test.tsx` |
| страница-маршрут, widget | охрана для гостя и вошедшего, данные, пустое состояние, основной сценарий, шапка, выход | `renderApp(path)` + `setupMockApi` | `app/router/routes.test.tsx` |
| store | значения по умолчанию, действия, ключ хранилища, подъём сохранённого | `vi.resetModules` | `features/theme/model/store.test.ts` |
| хук с эффектом | результат на DOM и в i18n — через компонент-обвязку | Testing Library | `features/theme/ui/theme-switcher.test.tsx` |
| конфиг | значения по умолчанию в dev и prod, приоритет источников, отказ с именем ключа | `vi.stubEnv`, `vi.resetModules` | `shared/config/index.test.ts` |
| i18n | локаль по умолчанию, каталог своей локали, одинаковые ключи каталогов | Vitest | `shared/i18n/index.test.ts` |
| наблюдаемость | без DSN — тишина, с DSN — один `init` со средой и релизом | `vi.mock` пакета | `shared/observability/index.test.ts` |
| bootstrap, провайдеры, `App` | старт по режиму, настройки клиента запросов, сборка | `vi.mock` своих модулей | `app/init.test.ts`, `app/providers/providers.test.tsx`, `app/root.test.tsx` |
| mock-обработчики | контракт ручек, владелец данных, сценарии, снимок базы, старт worker | `fetch` сквозь MSW | `shared/api/mock/handlers.test.ts`, `index.test.ts`, `persist.test.ts` |
| `shared/lib` | чистая функция: вход → выход | Vitest | `shared/lib/cn.test.ts`, `shared/lib/invariant.test.ts` |

Тест пишется по смыслу — исход и контракт (что увидит пользователь, что уйдёт на сервер, что ляжет в
кеш), а не строки реализации: элементы ищутся по роли и имени, граница — литералом, а не константой
модуля под тестом. Багфикс начинается с теста, который воспроизводит поломку.

## A11y

- В компонент-тестах — `await expectNoA11yViolations(container)` из набора: axe-core по разметке
  компонента. Правило `color-contrast` в нём выключено: в happy-dom нет раскладки и вычисленных
  стилей — контраст судит браузер
- В критичных e2e — `@axe-core/playwright`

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

## Gate

`pnpm test` — шаг гейта `pnpm check` (состав — `CLAUDE.md` § Гейт). Его роняют упавший тест,
забытый `.only` (`allowOnly: false`), тест без единой проверки (`requireAssertions`) и покрытие ниже
порогов. E2E (`pnpm test:e2e`) — отдельный запуск.

## Mocks в тестах

Запрос в тесте проходит настоящий путь: `apiClient` → `fetch` → MSW в Node → обработчики и сценарии
mock-слоя — те же, что в mock-режиме приложения.

```ts
import { db, HttpResponse, http, server, setScenario, setupMockApi } from '@/shared/lib/testing'

// На уровне файла: перед каждым тестом — чистая база в сценарии и обработчики mock-слоя.
setupMockApi('authenticated')

it('…', async () => {
  // Сменить сценарий посреди теста.
  setScenario('populated')
  // Подменить ответ ручки на один тест.
  server.use(http.get('/api/v1/session', () => HttpResponse.json(null, { status: 500 })))
  // Состояние «сервера» читается и правится через db.
  expect(db.session.count()).toBe(0)
})
```

- Запрос без обработчика роняет тест: MSW обрывает его, не пуская в сеть, а `setupMockApi` после
  теста бросает «Запрос без обработчика: <метод> <путь>» — даже если ошибку запроса проглотили
  Query или форма
- Сценарий `authenticated` — пользователь уже вошёл (сессия в базе, cookie в документе); `populated` —
  данные есть, сессии нет; `empty` — пустая база; `error` — каждая ручка отвечает 500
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
