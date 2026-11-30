---
description: Работа с env и секретами. Активируется при правке .env*, runtime config, docker/, vite.config.ts.
paths: [".env*", "src/shared/config/**", "docker/**", "vite.config.ts"]
---

# env и секреты

## Build-time vs runtime

| тип | где | пример |
|---|---|---|
| **build-time** | `import.meta.env.VITE_*` (Vite) | `VITE_API_MODE` |
| **runtime** | `window.__APP_CONFIG__` (пишет `docker/nginx-entrypoint.sh`) | `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `RELEASE` |

**Правило**: всё, что должно меняться **между средами без пересборки**, —
в runtime config. Всё, что **меняет поведение шаблонной сборки** (mock vs real
в dev) — build-time.

Build-time ключ объявляется в `src/shared/config/env.d.ts` (`ImportMetaEnv`):
ключ вне списка — ошибка типов (`strictImportMetaEnv`).

## .env-файлы

- `.env.example` — **закоммичен**, описывает build-time env с дефолтами
- `.env.local.example` — **закоммичен**, шаблон локального override
- `.env`, `.env.local`, `.env.*` — **в `.gitignore`**, никогда не коммитим

## Секреты

- Не хранятся в фронт-бандле. Cookie-auth (httpOnly) на стороне бэка.
- Sentry DSN — public by design, безопасно в runtime config.
- Runtime-значения приходят env-переменными контейнера (на VPS их задаёт
  `<org>/infra` в `.env`) → `nginx-entrypoint.sh` вписывает в `config.js`
  только перечисленные в нём не-секретные ключи, проверив формат каждого (вне
  формата — отказ старта); `config.js` публичен, как и бандл.

## Что нельзя

- ❌ Хранить access-token в localStorage / sessionStorage (XSS-риск)
- ❌ Подтягивать секреты в `import.meta.env.VITE_*` (попадают в публичный бандл)
- ❌ Логировать содержимое `runtimeConfig` целиком (если добавляешь не-public поле — фильтруй)
