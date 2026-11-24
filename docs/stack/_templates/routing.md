---
id: stack.routing
kind: routing
name: routing
status: draft
---

# routing

## TanStack Router

- Версия: `^1.95`
- Mode: **file-based**: опции генератора — `tsr.config.json`; дерево пишут dev-сервер
  (`tanstackRouter` в `vite.config.ts`) и `pnpm gen`, свежесть сверяет шаг гейта `gen:check`
- Routes dir: `src/pages/`
- Generated tree: `src/app/router/routeTree.gen.ts` (коммитится)
- Default preload: `intent`
- Scroll restoration: on

## Layouts

| layout | использует pages |
|---|---|
| `__root` (AppShell) | _список_ |
| _custom_ | _список_ |

## Guards

| guard | где | редирект |
|---|---|---|
| `authenticated` | `/profile`, `/todos` | `/login` |
| _other_ | _где_ | _куда_ |

## Generates

- `tsr.config.json` + `vite.config.ts#plugins[tanstackRouter]`
- `src/app/router/index.ts` — `createRouter`
- `src/pages/__root.tsx` — корневой layout

## Открытые вопросы

- _что_
