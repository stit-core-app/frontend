---
description: Тестовая дисциплина — где живут тесты, что покрывают, что в gate.
paths: ["src/**/*.test.{ts,tsx}", "src/**/*.spec.{ts,tsx}", "src/**/testing/**", "e2e/**", "vitest.*.ts"]
---

# Тесты

## Расположение

- **Unit/component** — рядом с модулем в слайсе: `entities/todo/ui/todo-item.test.tsx`
- **E2E** (Playwright) — отдельный `e2e/`, вне FSD-графа
- **Тестовые утилиты** — набор `@/shared/lib/testing` (`src/shared/lib/testing/`): mock-API, рендер с
  провайдерами, axe; `@/app/testing` — `renderApp(path)`: приложение целиком на адресе. Набор
  импортируют только тесты — в бандл он не попадает

## Что покрываем

- `entities/<name>/model/schema.ts` — Zod-схема (valid/invalid)
- `entities/<name>/api/queries.ts` — мутации (mock MSW) + invariants
- `features/<name>/ui/*` — поведение формы / действия + axe-доступность
- `widgets/<name>/ui/*` — рендер с разными состояниями + axe
- `pages/*.tsx` — route guards, основной сценарий (e2e лучше)
- `shared/lib/*` — pure-утилиты

## A11y

- В компонент-тестах — `await expectNoA11yViolations(container)` из набора: axe-core по разметке
  компонента. Правило `color-contrast` в нём выключено: в happy-dom нет раскладки и вычисленных
  стилей — контраст судит браузер
- В критичных e2e — `@axe-core/playwright`

## Gate

`pnpm test` (== `vitest run`) обязателен в `pnpm check`. E2E (`pnpm test:e2e`) —
отдельный запуск, не в gate, чтобы local-цикл оставался быстрым.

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

- Запрос без обработчика — ошибка теста, а не поход в сеть
- Сценарий `authenticated` — пользователь уже вошёл (сессия в базе, cookie в документе); `populated` —
  данные есть, сессии нет; `empty` — пустая база; `error` — каждая ручка отвечает 500
- Сам `apiClient` проверяется на своих обработчиках (`setupServer` из `msw/node`): его тест не
  зависит от ручек mock-слоя — образец `src/shared/api/client.test.ts`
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
