---
description: Жёсткие правила FSD v2.1 — слои, импорты, public API, размещение конкретики.
paths: ["src/**/*.ts", "src/**/*.tsx"]
---

# FSD-архитектура

## Слои (строго нисходяще)

```
app → pages → widgets → features → entities → shared
```

- `app` и `shared` — sliceless (слой == слайс)
- Остальные — слайсы; **между слайсами одного слоя импорт запрещён**
- Импорт **только** в более низкий слой через public API

Полная карта — `docs/reference/architecture.md`.

## Сегменты слайса (по назначению, не по типу)

| сегмент | для чего |
|---|---|
| `ui/` | React-компоненты |
| `model/` | store, schema, types, бизнес-логика |
| `api/` | запросы, мапперы |
| `lib/` | хелперы слайса |
| `config/` | константы, feature-flags |
| `index.ts` | **обязательный** public API |

**Запрещены** сегменты `components/`, `hooks/`, `utils/`, `types/` — это
группировка по типу. Steiger ловит как `segments-by-purpose`.

## Public API

- `index.ts` на каждом **слайсе** и **сегменте sliceless-слоя**
- **Explicit re-exports** — `export { foo } from './foo'`, не `export *`
- Внутри слайса — относительные пути; снаружи — `@/<layer>/<slice>`
- Deep-import (`@/<layer>/<slice>/ui/file`) — запрещён (Steiger `no-public-api-sidestep`)
- Реэкспорт — только из своего каталога (`./…`) или пакета: `export … from` из `../` и `@/` Steiger
  импортом не считает, его ловит плагин Biome `biome-plugins/reexport-own-dir.grit`. `@x`-файл сущности
  (`entities/<слайс>/@x/<потребитель>.ts`) реэкспортирует свой слайс — из `../…`, но не выше и не через `@/`

## Размещение

| что | где |
|---|---|
| Zod schema сущности (контракт API) | `src/entities/<name>/model/schema.ts` |
| HTTP-клиент | `src/shared/api/client.ts` |
| Route-tree (autogen) | `src/app/router/routeTree.gen.ts` |
| File-based routes | `src/pages/<slug>.tsx` или `src/pages/<slug>/route.ts` |
| Mock-слой | `src/shared/api/mock/` |
| Проектные UI-компоненты | `src/shared/ui/<name>/` |
| Семантические токены, темы | `src/app/styles/index.css` |

## Cross-feature

Фича A не импортирует фичу B напрямую. Варианты:

1. Поднять общее в `entities/` или `shared/`
2. Композировать в `widget`/`page`
3. `@x`-нотация — **только для `entities/`** (не для `features/`)

## Pages-first

При новой функциональности — начинаем с `pages/<slug>.tsx`. Выносим в
widget/feature **только когда** реально переиспользуется: слайс с одной ссылкой
сливается с местом использования. Правило Steiger `insignificant-slice`
выключено — учебные слайсы эталона нарушают его по природе.

## UI-компоненты

Компоненты пишутся в проекте и опираются только на собственный токен-слой
`app/styles/index.css`. Полное правило — `shared-ui`.

- `shared/ui/` — переиспользуемые примитивы и обёртки (layout-/biz-семантика)
- слайс-локальный UI — в `ui/`-сегменте слайса, поднимается в `shared/ui/`
  при реальном переиспользовании

## Дотошность декомпозиции и архитектурная гигиена

- **Продумывай границы до кода и сверяй со `strategy`.** Перед созданием или правкой слайса прокрути
  направление зависимостей, владение состоянием и соответствие артефактам `<org>/strategy`
  (`fsd/<surface>/`, `screens/<surface>/`, `design/`), а схемы `entities/<name>/model/schema.ts`
  сверяй с контрактом `openapi.json` бэкенда без маскировки расхождений приведением типов.
- **Никаких лишних прослоек и мёртвых слайсов.** Не плоди обёртки-передатчики и пустые барели «на
  вырост»; при переносе или замене функциональности удаляй старый слайс, неиспользуемые реэкспорты в
  `index.ts`, осиротевшие стили и устаревшие mock-ручки тем же коммитом.
