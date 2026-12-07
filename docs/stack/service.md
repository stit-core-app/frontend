---
id: stack.service
kind: service
name: service
status: stable
---

# service

## Идентичность

| поле | значение |
|---|---|
| name | `frontend` — веб-кабинет `stit-core-app`: единая тёмная оболочка для ПК и карты четырёх авторских методов stit (выпущена Карта процесса-опыта) |
| scope | `@stit-core-app/frontend` |
| repository | `git@git.stit.tech:stit-core-app/frontend.git` (публичное зеркало — `https://github.com/stit-core-app/frontend`) |
| image registry | `ghcr.io/stit-core-app/frontend` (публичная поставка для `make up`) и `git.stit.tech/stit-core-app/frontend` (`pnpm release`) |
| version scheme | semver `vX.Y.Z` — тег кода и образа кабинета; у корня `harness` и `strategy` — `app-vX.Y.Z` |
| owners | команда `stit-core-app` |

## Связь с проектом

Все репозитории проекта живут вложенными папками в корне проекта `~/git/stit-core-app/` (`stit-core-app/harness`):

- `../strategy` (`stit-core-app/strategy`) — design-time источник истины (`docs/projects/app/`);
- `../backend` (`stit-core-app/backend`) — HTTP API кабинета по same-origin `/api`, cookie-сессия с проверкой `Origin`, ошибки `application/problem+json`, контракт `openapi.json`;
- `../infra` (`stit-core-app/infra`) — локальный запуск стека в Docker из образов в GHCR (`make up`), вход внешнего агента (`make agent-login`) и выкатка через хаб на VPS (`make bump SVC=frontend TAG=vX.Y.Z`).

| поле | значение |
|---|---|
| project-slug | `app` — проект приложения в соседней рабочей копии `../strategy/docs/projects/app/` |
| strategy-path | `../strategy` |
| surface | `web` — экраны `screens/web/`, дизайн `design/` + `design/web/`, FSD-карта `fsd/web/` |

## Generates

- `package.json` — `"name": "@stit-core-app/frontend"`
- `README.md` и `CLAUDE.md` — паспорт сервиса, архитектура и навигация кабинета `stit-core-app/frontend`
