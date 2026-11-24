# Deployment

## Контракт образа

Что образ обещает хабу `<org>/infra`: по этому разделу хаб пишет `compose/frontend.yml`, не
читая код. Требование к среде или edge, которое добавил выпуск, — правка раздела и строка `ENV`
или `PROXY` handoff-блока выпуска.

### Env

| ключ | формат | умолчание | кто задаёт |
|---|---|---|---|
| `SENTRY_DSN` | пусто или `https://<ключ>@<хост>[:<порт>]/<номер проекта>` | пусто — ошибки никуда не уходят | хаб — из `.env` среды |
| `SENTRY_ENVIRONMENT` | `[A-Za-z0-9._-]+` | `production` | хаб — `${ENV}` |
| `RELEASE` | `[A-Za-z0-9._+-]+` | версия образа | образ; хаб не задаёт |

Ключи проверяются до старта nginx: значение вне формата — у `SENTRY_ENVIRONMENT` и `RELEASE` и
пустое — останавливает контейнер с кодом 1 до первого ответа, строка лога называет ключ; хаб
видит, что контейнер не стал `healthy`, и остаётся на прежнем теге. Значение по формату доходит
до `window.__APP_CONFIG__` как есть. Других ключей образ не читает: API — `/api` своего адреса,
mock-режима в образе нет.

### Запуск

| что | контракт |
|---|---|
| порт | `8080`, HTTP; других образ не слушает (`EXPOSE 80` — метка базового образа) |
| здоровье | `GET /healthz` → `200 ok`; его же зовёт `HEALTHCHECK` образа; ни API, ни приёмник ошибок не трогает |
| профиль | `read_only: true`, `tmpfs: [/tmp]`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`; процесс — uid 101, пишет только в `/tmp` |
| остановка | `SIGQUIT` — сигнал образа: nginx доотдаёт ответы в полёте |
| тег | `<registry>/<org>/frontend:vX.Y.Z`; `:latest` и `:edge` не выпускаются |

## Docker image

Один образ — любая среда. Конфиг приходит через env-переменные контейнера на
старте, не через build-time.

### Сборка

Dockerfile лежит в `docker/`, поэтому `-f` обязателен; образ —
`<registry>/<org>/frontend` (путь — `docs/stack/service.md § Идентичность`):

```bash
docker build -f docker/Dockerfile -t <registry>/<org>/frontend:<tag> .
docker push <registry>/<org>/frontend:<tag>
```

`pnpm install` в build-стадии монтирует необязательный BuildKit-секрет `npmrc`
в `/root/.npmrc` — он нужен, только если зависимости тянутся из приватного
npm-registry: `--secret id=npmrc,src=<путь к .npmrc>`. Без флага файла нет и
пакеты ставятся из публичного registry.

### Слои образа

- **build stage**: `node:24-alpine` + corepack + pnpm install + `pnpm build`
- **runtime stage**: `nginx:1.27-alpine` со скопированным `dist/`,
  `docker/nginx.conf` и `docker/nginx-entrypoint.sh`

## Runtime config

`docker/nginx-entrypoint.sh` запускается nginx-base-образом из
`/docker-entrypoint.d/` перед стартом nginx. Генерирует
`/usr/share/nginx/html/config.js` из env-переменных контейнера:

```js
window.__APP_CONFIG__ = {
  API_BASE_URL: "${API_BASE_URL:-/api}",
  API_MODE: "${API_MODE:-real}",
  SENTRY_DSN: "${SENTRY_DSN:-}",
  SENTRY_ENVIRONMENT: "${SENTRY_ENVIRONMENT:-production}",
  RELEASE: "${RELEASE:-unknown}"
}
```

`API_MODE=mock` поднимает контейнер в mock-режиме (MSW) — удобно для
демо-стендов; дефолт прод-образа — `real`.

`index.html` подгружает `/config.js` **до** основного бандла:

```html
<script src="/config.js"></script>
<script type="module" src="/src/app/main.tsx"></script>
```

`src/shared/config/index.ts` валидирует через Zod и кладёт в типизированный
`runtimeConfig`. Любой слой может его читать.

## nginx.conf

- `try_files $uri $uri/ /index.html` — SPA fallback
- `location /assets/` — `Cache-Control: public, immutable; expires 1y`
  (Vite хеширует имена)
- `location = /config.js` — `Cache-Control: no-store` (всегда свежий)
- `location = /healthz` — `200 ok\n` для liveness/readiness
- gzip + basic security headers (X-Frame-Options, X-Content-Type-Options,
  Referrer-Policy)

## Healthcheck

`HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz` в Dockerfile.

## Release handoff

Build+push делает разработчик через скилл `/release`:

1. Build image с тегом из git ref (`v1.2.3` или `<sha>`)
2. Push в registry: `<registry>/<org>/frontend:<v>` (по умолчанию Gitea
   `git.stit.tech`)
3. INFRA-HANDOFF: rollout выполняет `<org>/infra` —
   `make bump SVC=frontend TAG=<v>` (правит `FRONTEND_TAG` в `.env` VPS +
   force-recreate)

Выкатка — задача `<org>/infra`; отсюда деплой-команды не запускаются.
