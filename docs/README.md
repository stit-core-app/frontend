# docs/ — карта документации `stit-core-app/frontend`

Документация описывает устройство кабинета `stit-core-app/frontend` и его стыки с соседними репозиториями проекта.
Продуктовые и интерфейсные решения проектируются в соседней рабочей копии `../strategy/docs/projects/app/`,
платформенные решения кабинета фиксируются в `docs/stack/`.

## Слои документации

| Каталог | Вопрос | Вход |
|---|---|---|
| [`stack/`](./stack/README.md) | **на какой платформе работает кабинет** (паспорт сервиса и артефакты стека) | `/stack-deep-dive` |
| [`reference/`](./reference/) | **архитектура, экосистема и контракт образа** (стационарные справочники) | вручную / `pnpm template:update` |

## Внешние артефакты (`../strategy` и `../backend`)

Проектирование продукта живёт в соседней рабочей копии `../strategy` (`stit-core-app/strategy`, форк
`business-strategy-template`; поиск задают поля `project-slug`, `strategy-path` и `surface` в
[`stack/service.md`](./stack/service.md)), внутри `docs/projects/app/`:

- **`fsd/web/`** — FSD-карта кабинета (8 файлов слайсов: `entities`, `features`, `pages`, `widgets`, `app`,
  `shared-*`, заполняется строго после принятого макета) — **первичный вход `/scaffold`**; ведётся в `../strategy`
  скиллом `/fsd-deep-dive`, здесь читается только на чтение.
- **`screens/web/`** — карта экранов `map.md` (маршруты, охрана доступа, состояние в адресе), ключи текстов
  `texts.md`, потоки и оболочки.
- **`design/` и `design/web/`** — пакет дизайна (`system.tokens.json`, `DESIGN.md`), манифест готовности
  `ready.yaml` и голос продукта `voice*.yaml`.
- **`vision.md`, `surface.md`, `interface/web/`, `services/<svc>/domains/<ctx>/`** — контекст продукта, Карта
  реализации историй (`story-map.yaml`, `ia.yaml`), объекты глоссария и доменные сущности бэкенда.

Контракт HTTP API по same-origin `/api` сверяется со спекой `openapi.json` на теге релиза соседней рабочей копии
`../backend` (`stit-core-app/backend`). Чтение соседей строго одностороннее: этот репозиторий в `../strategy` и
`../backend` не пишет.

## Справочники и руководства

- [`reference/architecture.md`](./reference/architecture.md) — слои FSD, сегменты, public API, токен-слой и стек линтеров
- [`reference/ecosystem.md`](./reference/ecosystem.md) — место в экосистеме `stit-core`, корень проекта, операционный флоу и контракты с соседями
- [`reference/deployment.md`](./reference/deployment.md) — Dockerfile, rootless nginx, валидация runtime config, CSP, приёмка образа и выпуск
- [`reference/observability.md`](./reference/observability.md) — подключение Sentry / GlitchTip по `SENTRY_DSN` и метрики Web Vitals
- [`contributing.md`](./contributing.md) — устройство обвязки `.claude/` и `.agents/`, гейты и обновление `.template/` (`pnpm template:update`)

## Forward-only и чистота без хвостов

Все документы фиксируют только текущее устройство кабинета и активные планы (`.claude/plans/`). Без журналов
«было/стало», без обратных changelog в прозе и без следов отменённых решений: при замене решения старые описания и
мёртвый код удаляются тем же коммитом. История живёт в `git log` и тегах релизов.
