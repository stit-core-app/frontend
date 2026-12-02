---
id: stack.service
kind: service
name: service
status: draft
---

# service

## Идентичность

| поле | значение |
|---|---|
| name | `frontend` — кабинет stit-core-app: общая оболочка и карты методов, пилот — Карта процесса-опыта |
| scope | `@stit-core-app/frontend` |
| repository | `git@git.stit.tech:stit-core-app/frontend.git` |
| image registry | `git.stit.tech/stit-core-app/frontend` — путь из `origin`, его берёт `pnpm release` |
| version scheme | semver `vX.Y.Z` — тег кода этого репо; у корня и стратегии — `app-vX.Y.Z` |
| owners | владелец stit-core-app |

## Связь с экосистемой

Sibling-checkout'ы форков одной org — соседние папки корня проекта `stit-core-app`:

- strategy: `git.stit.tech/stit-core-app/strategy` — design SoT; поля резолва ниже
- infra: `git.stit.tech/stit-core-app/infra` — хаб: сквозные задачи и выкатка (`make bump SVC=frontend TAG=`)
- backend: `git.stit.tech/stit-core-app/backend` — API кабинета, контракт — его `openapi.json`

| поле | значение |
|---|---|
| project-slug | `app` — проект приложения в strategy (`docs/projects/app/`) |
| strategy-path | `../strategy` |
| surface | `web` — FSD-карта кабинета: `../strategy/docs/projects/app/fsd/web/` |

## Generates

- `package.json` — `name`, `version`
- `README.md` — шапка проекта

## Открытые вопросы

- Имя пакета и шапка README — ещё шаблона: их переносит `/de-template`, когда остальные записи стека станут stable.
