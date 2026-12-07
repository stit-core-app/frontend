<div align="center">

# stit-core-app / frontend

### Веб-кабинет единого приложения для четырёх авторских методов stit

Единая тёмная оболочка для ПК, управление проектами, интерактивный холст Карты процесса-опыта, подтверждение допущений ИИ-агентов и сверка с файлами стратегии.

[![License](https://img.shields.io/badge/license-Apache--2.0-2563eb)](LICENSE)
[![Standard](https://img.shields.io/badge/stit--core-spa--frontend--template-6366f1)](https://github.com/stit-core/spa-frontend-template)

</div>

---

[stit-core-app](https://github.com/stit-core-app) — единое stateless-приложение для четырёх авторских методов stit:
Карты процесса-опыта и Карты реализации историй (методы Андрея Шапиро), Карты гипотез и LinkedSWOT (методы
Александра Бындю). Этот репозиторий — веб-кабинет приложения (React SPA). Первый метод — **Карта процесса-опыта** —
реализован и работает в полном объёме; следующие методы подключаются модулями в ту же оболочку по её образцу.

Встроенного ИИ в кабинете нет: внешние агенты (`Claude Code, Codex, Antigravity`) читают карты и предлагают правки
через открытый REST API бэкенда (`openapi.json`), а человек видит их допущениями на холсте и принимает или отклоняет.

## Что умеет кабинет

- **Вход и общая оболочка.** Вход по почте и паролю с возвратом на целевой экран; единая тёмная тема для ноутбука и
  широкого монитора (мобильной версии нет), общая шапка, левая навигация, База знаний и переключатель методов.
- **Проекты и встроенные примеры.** Список проектов плитками со снимком карты, описанием и архивом, поиск карт и
  создание новой карты. Из коробки доступны два проекта: «stit-core» («Как работать со stit-core») и учебный проект
  «Сеть клиник» («Визит к врачу»).
- **Холст Карты процесса-опыта.** Дорожки, ключевые точки, триггеры, события, линии, каналы, серые зоны, белые пятна,
  полоса этапов, табличка и легенда на листе; плавный масштаб, уровни детализации, срез момента и строковый фильтр по
  каналам.
- **Правка руками и вместе с агентом.** Добавление, соединение, перенос и редактирование свойств элементов в боковой
  панели, отмена последней правки (`Ctrl+Z`). Предложения агента приходят допущениями с наглядным разрешением
  конфликтов.
- **Файлы стратегии.** Дерево YAML-файлов карты с режимом «Карта / Файл» и листом сверки расхождений при правке
  файлов мимо кабинета (перенести изменения с диска в базу или перезаписать файлы на диске).
- **Доступность.** Навигация стрелками по знакам холста, пошаговое закрытие панелей по `Esc`, семантические подписи
  для экранного чтеца и проверка `axe` на каждом экране.

## Установка всего приложения

Кабинет работает в связке с бэкендом и базой Postgres. Весь стек поднимается локально в Docker одной командой
(`make up`) из готовых публичных образов в GHCR по инструкции в репозитории
[stit-core-app/infra](https://github.com/stit-core-app/infra).

## Локальная разработка

Требуются Node.js 24 (`.nvmrc`) и `pnpm` 10:

```bash
pnpm install                             # зависимости и git-хуки lefthook
pnpm exec playwright install chromium    # браузер для смоук-тестов pnpm test:e2e
pnpm dev                                 # http://localhost:5173 (MSW mock-режим по умолчанию)
```

В режиме разработки по умолчанию запросы `/api/*` обслуживает MSW — запущенный бэкенд не нужен. Локальные настройки
задаются в `.env.local` (образец — `.env.local.example`):
- `VITE_MOCK_DEVTOOLS=1` — включает панель переключения сценариев MSW в углу экрана;
- `VITE_API_MODE=real` — проксирует `/api` на живой бэкенд по адресу `VITE_API_TARGET` (по умолчанию `http://localhost:8080`).

| Команда | Назначение |
|---|---|
| `pnpm dev` | сервер разработки Vite |
| `pnpm build` | production-сборка |
| `pnpm test` | тесты Vitest с контролем порогов покрытия |
| `pnpm test:e2e` | браузерный смоук Playwright + `axe` по production-сборке |
| `pnpm lint` · `pnpm steiger` | Biome + ESLint (0 предупреждений и подавлений) и проверка слоёв FSD |
| `pnpm mutate` | мутационный прогон по `scripts/mutants.txt` |
| `pnpm accept:image` | машинная приёмка Docker-образа по контракту безопасности и CSP |
| `pnpm template:update` | обновление агентной обвязки из шаблона `spa-frontend-template` (`/upgrade`) |
| `pnpm check` | полный гейт перед коммитом и push ([`CLAUDE.md` § Гейт](CLAUDE.md#гейт)) |

## Архитектура, гигиена и документация

Стек: React 19.2 (React Compiler 1.0), TypeScript 6 (`strict`), Vite 8, TanStack Router / Query / Form, Zustand,
Zod 4, Tailwind CSS v4 на собственных семантических токенах, Lingui 5, Vitest 4, Playwright.

- **Строгие сквозные контракты и живой рантайм.** Код строится по артефактам проектирования из соседней рабочей копии
  `../strategy/docs/projects/app/` (`screens/web/`, `design/`, `fsd/web/`), границы Feature-Sliced Design удерживает
  Steiger, ответы API валидируются Zod-схемами против `openapi.json` бэкенда, а самопроверка гейта (`pnpm check:gate`)
  верифицирует каждый линтер и хук на негативных фикстурах.
- **Ресурсная и архитектурная чистота.** В коде запрещены inline-подавления линтеров и мёртвые хвосты; production-образ
  работает на непривилегированном nginx (`uid 101`, `read_only`, `cap_drop: ALL`) со строгой CSP и явными лимитами
  памяти в `stit-core-app/infra`.

| Документ | О чём |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md) | операционное ядро и роутер для ИИ-агентов (`Claude Code, Codex, Antigravity`) |
| [`docs/README.md`](docs/README.md) | карта документации и входы из `../strategy` |
| [`docs/stack/service.md`](docs/stack/service.md) | паспорт сервиса `stit-core-app/frontend` |
| [`docs/reference/architecture.md`](docs/reference/architecture.md) | слои FSD и правила public API |
| [`docs/reference/ecosystem.md`](docs/reference/ecosystem.md) | место в проекте `stit-core-app` и стандарте `stit-core` |
| [`docs/reference/deployment.md`](docs/reference/deployment.md) · [`SECURITY.md`](SECURITY.md) | контракт Docker-образа, nginx, CSP и политика безопасности |
| [`docs/contributing.md`](docs/contributing.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) | устройство обвязки `.claude/` и `.agents/`, гейты и правила вклада |

## Репозитории `stit-core-app`

| Репозиторий | Назначение |
|---|---|
| [harness](https://github.com/stit-core-app/harness) | корень проекта: единая карта `CLAUDE.md` / `AGENTS.md` и корневые скиллы |
| [strategy](https://github.com/stit-core-app/strategy) | проектирование: продукт, КРИ, экраны, тексты, дизайн-система, макет, FSD-карта, домены |
| **frontend** | веб-кабинет приложения (этот репозиторий) |
| [backend](https://github.com/stit-core-app/backend) | бэкенд (Go + Postgres): проекты и карты, детерминированный обмен со `strategy/`, REST API |
| [infra](https://github.com/stit-core-app/infra) | локальная установка в Docker из образов в GHCR и выкатка через хаб на VPS |

Основа репозитория — шаблон [`spa-frontend-template`](https://github.com/stit-core/spa-frontend-template) стандарта
[`stit-core`](https://github.com/stit-core). Карта процесса-опыта — метод Андрея Шапиро
([ashapiro.ru/xpm](https://ashapiro.ru/xpm)); `stit-core-app` — независимая реализация авторских методов без
копирования товарных знаков, текстов и логотипов авторов.

## Лицензия

**Apache-2.0** — см. [`LICENSE`](LICENSE).
