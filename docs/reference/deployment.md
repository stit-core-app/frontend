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

Ключи проверяются до старта nginx: значение вне формата (у `SENTRY_ENVIRONMENT` и `RELEASE` — и
пустое) останавливает контейнер с кодом 1 до первого ответа, строка лога называет ключ; хаб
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
| сервис хаба | имя репо: у форка `<org>/frontend` — `frontend`, выкатка — `make bump SVC=frontend TAG=vX.Y.Z` (`FRONTEND_TAG`) |

### Маршрут к API

Кабинет ходит на `/api` своего адреса — `https://app.<домен>/api/…`: один origin, CORS не нужен,
CSP — `connect-src 'self'`. Edge ведёт `/api` хоста кабинета на сервис `backend`; бэкенду —
`HTTP_CORS_ORIGINS=https://app.<домен>`: по нему он сверяет `Origin` изменяющих запросов с cookie
сессии. Запрос к `/api`, дошедший до образа, — ошибка маршрута edge: образ отвечает 404 любым
методом, а не страницей приложения.

### Заголовки

| заголовок | кто ставит | что |
|---|---|---|
| `Content-Security-Policy` | образ, на каждом ответе | политика `docker/csp.txt`; `connect-src` — плюс origin приёмника из `SENTRY_DSN` |
| `Cache-Control` | образ | `no-cache` — страница и файлы корня; `public, max-age=31536000, immutable` — найденный ассет; `no-store` — `config.js` |
| `Content-Encoding`, `Vary` | образ | gzip — готовые `.gz` сборки; edge ответ не пережимает |
| `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` | edge | канон заголовков хаба |
| `X-Frame-Options` | никто | встраивание закрывает `frame-ancestors 'none'` |

Что из контракта держит образ, проверяет `pnpm accept:image` (§ Приёмка образа) — на каждом выпуске
до тега.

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
| `NGINX_IMAGE` | `nginx:stable-alpine-slim` | база рантайма — тег stable-ветки nginx; `pnpm release` закрепляет его digest на момент сборки |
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
  dev-заглушка `config.js`, текстовые файлы (`html`, `js`, `css`, `svg`, `json`) получают сжатую
  копию рядом — `gzip -9 -k`
- **runtime** — `${NGINX_IMAGE}` без заглушек сайта, конфига сервера и скриптов старта базы: свои
  `docker/nginx.conf` и политика CSP `docker/csp.txt` (в `/etc/nginx/`), `docker/nginx-entrypoint.sh`
  (`ENTRYPOINT`), `dist/` в `/usr/share/nginx/html`; метки версии, коммита и базы; `USER 101:101`,
  `EXPOSE 8080`, `HEALTHCHECK` на `/healthz` (первая проба — через секунду после старта; флаг
  `--start-interval` знают Docker Engine ≥ 25 и его сборщик)

В контекст сборки попадают только входы `pnpm build` и рантайм-стадии — список `.dockerignore`:
`package.json`, `pnpm-lock.yaml`, `.npmrc`, `tsconfig.json`, `tsr.config.json`, `vite.config.ts`,
`vitest.setup.ts` (типы матчеров тестов, которые проверяет `tsc -b`), `index.html`, `src/`,
`public/`, `docker/nginx.conf`, `docker/nginx-entrypoint.sh`, `docker/csp.txt`. Новый вход сборки
дописывается туда же — без него образ не соберётся.

## Приёмка образа

```bash
pnpm accept:image <image> [port]
```

`scripts/accept-image.sh` (sh, curl, node; порт по умолчанию — 4380) поднимает собранный образ и
проверяет:

- **образ** — процесс не root, версия выпуска в метке, nginx stable-ветки (чётный минор), в корне
  сайта нет карт исходников, заглушек базы и `config.js`, `index.html` сборки грузит `/config.js`, у
  каждого текстового файла — сжатая копия `.gz`
- **запуск** — в профиле контракта (`--read-only --tmpfs /tmp --cap-drop ALL --security-opt
  no-new-privileges`) `/healthz` отвечает 200, `HEALTHCHECK` даёт `healthy`, процессы — не root,
  слушает только 8080, в конфиге — ровно ключи контракта с умолчаниями (`RELEASE` — версия образа),
  `docker stop` — выход 0 за доли секунды (сигнал дошёл до nginx); без профиля образ тоже поднимается
- **ответы** — на каждом виде ответа (страница, запасной маршрут, ассет, 404, `config.js`, `/healthz`,
  `/api`, dot-путь, `/.well-known/`) один заголовок CSP с одной политикой, и она держит свойства CSP из
  `SECURITY.md § Образ` — литерал приёмки, а не `docker/csp.txt`: ослабленная в репо политика
  приёмку не проходит; с `SENTRY_DSN` `connect-src` — ровно `'self'` и origin приёмника; заголовков
  безопасности edge (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` и других) нет;
  `Server` без версии; кеш — `no-cache` у страницы, год и `immutable` только у найденного ассета,
  `no-store` у `config.js`; страница, JS и CSS уходят gzip с `Vary`;
  `/api` и `/api/…` любым методом, dot-пути и `/.well-known/` без файла — 404, а не страница;
  каталог без слеша — запасной маршрут без редиректа и с чужим `Host`; у `/healthz` один
  `Content-Type: text/plain`
- **env** — таблица значений по каждому ключу контракта: значение по формату доходит до
  `window.__APP_CONFIG__` как есть; вне формата — у каждого ключа кавычка и обратная косая черта
  отдельными значениями, а ещё пусто, перевод строки, пробел, тег, выражение JS, подстановка
  оболочки, DSN без схемы, не `https` или с секретом — контейнер выходит с кодом 1, не ответив ни на
  один запрос, лог называет ключ; ключи не из контракта (`API_MODE=mock`, `API_BASE_URL`) в конфиг не
  попадают

## Runtime config

`docker/nginx-entrypoint.sh` — `ENTRYPOINT` образа. Каждый ключ контракта он сверяет с шаблоном
формата целиком (`grep -Ex`, строка значения без перевода строки) и на первом несовпадении выходит с
кодом 1 и строкой лога `nginx-entrypoint: <ключ>: …` — nginx не стартует. Затем пишет в
`/tmp/runtime` только из проверенных значений строку CSP для nginx (`csp.conf`: политика
`docker/csp.txt`, `connect-src` — плюс origin приёмника из `SENTRY_DSN`) и `config.js`, отдаёт
процесс nginx (`exec`), а тот отдаёт `config.js` по `/config.js`:

```js
window.__APP_CONFIG__ = {
  SENTRY_DSN: "",
  SENTRY_ENVIRONMENT: "production",
  RELEASE: "v1.2.3"
};
```

В шаблонах форматов нет кавычки, обратной косой черты, `<` и пробела: значение не выходит из своей
строки и не исполняется. Других ключей скрипт не читает: адрес API — `/api` своего адреса, режим
API — `real` (умолчание prod-сборки), mock-режим из env не включается.

`index.html` подгружает `/config.js` **до** основного бандла:

```html
<script src="/config.js"></script>
<script type="module" src="/src/app/main.tsx"></script>
```

`src/shared/config/index.ts` валидирует через Zod и кладёт в типизированный
`runtimeConfig`. Любой слой может его читать.

Новый ключ ложится во все места сразу; на этот список ссылаются `/de-template` и
`/stack-deep-dive`:

- поле Zod-схемы в `src/shared/config/index.ts`;
- строка `check` с шаблоном формата и строка `config.js` в `docker/nginx-entrypoint.sh`;
- `ENV` с умолчанием в `docker/Dockerfile`;
- строка таблицы env § Контракт образа;
- имя в `KEYS` и значения по формату и вне его в `scripts/accept-image.sh`.

## nginx.conf

- основной конфиг nginx: два воркера, pid и временные каталоги — в `/tmp`, порт 8080; версии в
  `Server` нет (`server_tokens off`), редирект — только путём, без схемы, хоста и порта контейнера
  (`absolute_redirect off`)
- CSP — на уровне `server`, на каждом ответе: `add_header_inherit merge` (nginx ≥ 1.29.3) доносит
  заголовок и до `location` со своими `add_header`; строку `include /tmp/runtime/csp.conf` пишет
  входной скрипт. Кто ставит остальные заголовки — § Контракт образа, «Заголовки»
- `location /` — `try_files $uri /index.html`: всё, что не файл, — страница приложения, адрес
  разбирает клиентский роутер; без `$uri/` каталог не уводит редиректом. `Cache-Control: no-cache` —
  `index.html` и файлы корня сверяются с сервером на каждой загрузке
- `location /assets/` — `Cache-Control: public, max-age=31536000, immutable` только на успешных
  ответах (Vite хеширует имена); нет файла — 404 без годового кеша
- `location = /config.js` — файл входного скрипта из `/tmp/runtime`, `Cache-Control: no-store`
- `location = /healthz` — `200 ok\n`, `text/plain`, для liveness/readiness
- `/api`, `/api/…` и dot-пути (`/.env`, `/.git/…`) — 404 любым методом: запрос к API, дошедший до
  образа, — ошибка маршрута edge, а не страница приложения
- `location ^~ /.well-known/` — файлы `public/.well-known/` форка (RFC 8615: `security.txt`, ссылки
  мобильного приложения) как есть, `Cache-Control: no-cache`; `^~` ставит его раньше правила
  dot-путей; запасного маршрута нет — нет файла, 404
- сжатие — `gzip_static`: nginx отдаёт готовый `.gz` сборки с `Vary: Accept-Encoding`, сам не жмёт

## Выпуск

```bash
pnpm release vX.Y.Z                # выпуск (скилл /release)
DRY_RUN=1 pnpm release vX.Y.Z      # репетиция до тега
```

`scripts/release.sh` по шагам; отказ на любом шаге до тега — выход с кодом ≠ 0, тега нет:

1. **preflight** — версия `vX.Y.Z`; путь образа `<host>/<org>/<репо>` из `git remote get-url origin`
   (`IMAGE=<путь>` — свой); есть `git`, `docker` с `buildx`, `curl`, `node`, `pnpm`; рабочее дерево
   чистое; ветка `main`, на HEAD нет другого тега версии, а тег `vX.Y.Z`, если уже есть, —
   аннотированный и на HEAD; подтверждение `y` в TTY или `RELEASE_YES=1`
2. **гейт** — `pnpm check`
3. **образ из коммита HEAD** — контекст сборки — `git archive HEAD`, а не рабочее дерево; база —
   тег `NGINX_IMAGE` из `docker/Dockerfile`, закреплённый digest-ом на момент выпуска; `--pull`;
   `VERSION` и `REVISION` — версия и коммит в метках образа; `~/.npmrc` оператора, если есть, —
   секрет `npmrc`
4. **приёмка** — `pnpm accept:image` на собранном образе
5. **тег** — аннотированный `vX.Y.Z` на HEAD; остаётся локальным, его push — `git push origin vX.Y.Z`
6. **push образа** — `docker push`, digest — из registry
7. **INFRA-HANDOFF** — блок для хаба: образ с digest, база с digest, коммит; `ACTION` — `make bump
   SVC=<репо> TAG=vX.Y.Z`; `ENV` — ключи входного скрипта, которых не было в прошлом теге;
   `PROXY` — изменился ли раздел «Контракт образа» с прошлого тега; разделы `## Handoff` активных
   планов. Первый выпуск (прошлого тега нет) печатает порядок для среды: DNS `app.<DOMAIN>`, сервис
   по контракту образа, адрес кабинета в `HTTP_CORS_ORIGINS` бэкенда, профиль, `make bump`

Репетиция (`DRY_RUN=1`) проходит шаги 1–4 и 7 без проверок ветки и тега и без подтверждения: тега и
push нет, digest образа — «после push». Выкатка — задача `<org>/infra`; отсюда деплой-команды не
запускаются.
