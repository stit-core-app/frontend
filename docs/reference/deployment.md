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

## Образ

Один образ — любая среда: сборка ничего не знает о среде, конфиг приходит env-переменными
контейнера на старте.

```bash
docker build -f docker/Dockerfile -t <registry>/<org>/frontend:<tag> .
```

Dockerfile лежит в `docker/`, поэтому `-f` обязателен. Аргументы сборки:

| аргумент | умолчание | что задаёт |
|---|---|---|
| `NODE_VERSION` | `24` | мажор Node стадии сборки; новый мажор проверяют сборкой с ним и `pnpm accept:image` |
| `NGINX_IMAGE` | `nginx:stable-alpine-slim` | база рантайма — тег stable-ветки nginx |
| `VERSION` | `dev` | версия выпуска: метка `org.opencontainers.image.version` и умолчание `RELEASE` |
| `REVISION` | пусто | коммит сборки: метка `org.opencontainers.image.revision` |

`pnpm install` монтирует необязательный BuildKit-секрет `npmrc` в `/root/.npmrc` — он нужен,
только если зависимости тянутся из приватного npm-registry: `--secret id=npmrc,src=<путь к .npmrc>`.
Без флага файла нет и пакеты ставятся из публичного registry.

Стадии `docker/Dockerfile`:

- **build** — `node:${NODE_VERSION}-alpine`; pnpm ровно версии `packageManager` через
  `npm install -g` (corepack не нужен — в Node ≥ 25 его нет); `pnpm install --frozen-lockfile
  --ignore-scripts` (`prepare` → `lefthook install` требует git, скрипты зависимостей сборке не
  нужны; стор — в `--mount=type=cache`); `pnpm build`; из `dist/` уходят карты исходников и
  dev-заглушка `config.js`
- **runtime** — `${NGINX_IMAGE}` без заглушек сайта, конфига сервера и скриптов старта базы: свои
  `docker/nginx.conf` (`/etc/nginx/nginx.conf`) и `docker/nginx-entrypoint.sh` (`ENTRYPOINT`),
  `dist/` в `/usr/share/nginx/html`; метки версии, коммита и базы; `USER 101:101`,
  `EXPOSE 8080`, `HEALTHCHECK` на `/healthz` (первая проба — через секунду после старта; флаг
  `--start-interval` знают Docker Engine ≥ 25 и его сборщик)

В контекст сборки попадают только входы `pnpm build` и рантайм-стадии — список `.dockerignore`:
`package.json`, `pnpm-lock.yaml`, `.npmrc`, `tsconfig.json`, `tsr.config.json`, `vite.config.ts`,
`vitest.setup.ts` (типы матчеров тестов, которые проверяет `tsc -b`), `index.html`, `src/`,
`public/`, `docker/nginx.conf`, `docker/nginx-entrypoint.sh`. Новый вход сборки дописывается
туда же — без него образ не соберётся.

## Приёмка образа

```bash
pnpm accept:image <image> [port]
```

`scripts/accept-image.sh` (sh, curl, node; порт по умолчанию — 4380) поднимает собранный образ и
проверяет:

- **образ** — процесс не root, версия выпуска в метке, nginx stable-ветки (чётный минор), в корне
  сайта нет карт исходников, заглушек базы и `config.js`, `index.html` сборки грузит `/config.js`
- **запуск** — в профиле контракта (`--read-only --tmpfs /tmp --cap-drop ALL --security-opt
  no-new-privileges`) `/healthz` отвечает 200, `HEALTHCHECK` даёт `healthy`, процессы — не root,
  слушает только 8080, в конфиге — ровно ключи контракта с умолчаниями (`RELEASE` — версия образа),
  `docker stop` — выход 0 за доли секунды (сигнал дошёл до nginx); без профиля образ тоже поднимается
- **env** — таблица значений по каждому ключу контракта: значение по формату доходит до
  `window.__APP_CONFIG__` как есть; вне формата — пусто, кавычка, перевод строки, обратная косая
  черта, пробел, тег, выражение JS, подстановка оболочки, DSN без схемы, не `https` или с секретом —
  контейнер выходит с кодом 1, не ответив ни на один запрос, лог называет ключ; ключи не из
  контракта (`API_MODE=mock`, `API_BASE_URL`) в конфиг не попадают

## Runtime config

`docker/nginx-entrypoint.sh` — `ENTRYPOINT` образа. Каждый ключ контракта он сверяет с шаблоном
формата целиком (`grep -Ex`, строка значения без перевода строки) и на первом несовпадении выходит с
кодом 1 и строкой лога `nginx-entrypoint: <ключ>: …` — nginx не стартует. Затем пишет
`/tmp/runtime/config.js` только из проверенных значений и отдаёт процесс nginx (`exec`), а тот
отдаёт этот файл по `/config.js`:

```js
window.__APP_CONFIG__ = {
  SENTRY_DSN: "",
  SENTRY_ENVIRONMENT: "production",
  RELEASE: "v1.2.3"
};
```

В шаблонах форматов нет кавычки, обратной косой черты, `<` и пробела: значение не выходит из своей
строки и не исполняется. Других ключей скрипт не читает: адрес API — `/api` своего адреса, режим
API — `real` (умолчание prod-сборки), mock-режим из env не включается. Новый ключ — строки `check`
и `config.js` в скрипте, `ENV` в `docker/Dockerfile`, строка таблицы «Контракт образа» и его
значения в `scripts/accept-image.sh`.

`index.html` подгружает `/config.js` **до** основного бандла:

```html
<script src="/config.js"></script>
<script type="module" src="/src/app/main.tsx"></script>
```

`src/shared/config/index.ts` валидирует через Zod и кладёт в типизированный
`runtimeConfig`. Любой слой может его читать.

## nginx.conf

- основной конфиг nginx: два воркера, pid и временные каталоги — в `/tmp`, порт 8080
- `try_files $uri $uri/ /index.html` — SPA fallback
- `location /assets/` — `Cache-Control: public, immutable; expires 1y`
  (Vite хеширует имена)
- `location = /config.js` — файл входного скрипта из `/tmp/runtime`, `Cache-Control: no-store`
- `location = /healthz` — `200 ok\n` для liveness/readiness
- gzip + basic security headers (X-Frame-Options, X-Content-Type-Options,
  Referrer-Policy)

## Release handoff

Build+push делает разработчик через скилл `/release`:

1. Build image с тегом из git ref (`v1.2.3` или `<sha>`)
2. Push в registry: `<registry>/<org>/frontend:<v>` (по умолчанию Gitea
   `git.stit.tech`)
3. INFRA-HANDOFF: rollout выполняет `<org>/infra` —
   `make bump SVC=frontend TAG=<v>` (правит `FRONTEND_TAG` в `.env` VPS +
   force-recreate)

Выкатка — задача `<org>/infra`; отсюда деплой-команды не запускаются.
