---
id: stack.config
kind: config
name: config
status: draft
---

# config

## Runtime config keys

`window.__APP_CONFIG__` — пишет `docker/nginx-entrypoint.sh` из env-переменных
контейнера, проверив формат каждого ключа (вне формата — отказ старта); валидирует
Zod в `src/shared/config/index.ts`. Адрес API ключом не задаётся — `/api` своего адреса.

| key | формат | default | назначение | secret? |
|---|---|---|---|---|
| `SENTRY_DSN` | пусто или `https://<ключ>@<хост>[:<порт>]/<номер>` | `""` | DSN Sentry, пустой = выключен | нет (public DSN) |
| `SENTRY_ENVIRONMENT` | `[A-Za-z0-9._-]+` | `production` | tag среды | нет |
| `RELEASE` | `[A-Za-z0-9._+-]+` | версия образа | tag релиза для Sentry | нет |
| _добавить_ | _формат_ | _default_ | _что_ | _да/нет_ |

## Build-time env (VITE_*)

| key | values | default | назначение |
|---|---|---|---|
| `VITE_API_MODE` | `mock` / `real` | `mock` | dev-режим API |
| `VITE_API_TARGET` | URL | `http://localhost:8080` | таргет proxy для `real` |
| `VITE_MOCK_SCENARIO` | имя из `SCENARIOS` (`populated`, `empty`, `error-load` и другие) | `populated` | стартовый mock-сценарий |
| `VITE_MOCK_DEVTOOLS` | `0` / `1` | `0` | dev-UI переключателя сценариев |

## Секреты

Cookie-auth: сервер выставляет httpOnly cookie сессии. Фронт токены не хранит.
DSN Sentry — public by design, безопасно в runtime config.

## Generates

- `.env.example` — список build-time env с дефолтами
- `docker/nginx-entrypoint.sh` — проверка формата и строка `config.js` каждого runtime key
- `docker/Dockerfile` — `ENV` с дефолтами runtime keys
- `docs/reference/deployment.md § Контракт образа` — таблица env для хаба
- `scripts/accept-image.sh` — `KEYS` и значения каждого runtime key в приёмке образа
- `src/shared/config/index.ts` — Zod-схема `RuntimeConfig`

## Открытые вопросы

- _что_
