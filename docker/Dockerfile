# Образ кабинета: сборка SPA на Node, рантайм — nginx поддерживаемой stable-ветки без root.
# Контракт с хабом — docs/reference/deployment.md § Контракт образа.

# Мажор Node — аргумент сборки; новый мажор проверяется сборкой с --build-arg NODE_VERSION=<мажор>
# и приёмкой образа (pnpm accept:image).
ARG NODE_VERSION=24
# Тег ведёт по stable-ветке nginx: исправления базы приходят пересборкой, без правки Dockerfile;
# выпуск (scripts/release.sh) закрепляет digest тега на момент сборки.
ARG NGINX_IMAGE=nginx:stable-alpine-slim

# ── build ───────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS build

WORKDIR /app
# Стор pnpm — $PNPM_HOME/store: его держит cache-mount между сборками.
ENV PNPM_HOME=/pnpm CI=1

COPY package.json pnpm-lock.yaml .npmrc ./
# Ровно версия packageManager и без corepack: в Node ≥ 25 его нет.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm install -g "$(node -p "require('./package.json').packageManager")"
# --ignore-scripts: `prepare` → `lefthook install` требует git, а скрипты зависимостей сборке
# не нужны — нативные бинарники приходят optional-пакетами.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts

COPY . .
# В корень сайта — только то, что отдаёт сервер: без карт исходников и без dev-заглушки
# config.js (/config.js пишет входной скрипт из env контейнера). Текстовые файлы — ещё и
# сжатыми рядом (.gz): nginx отдаёт их через gzip_static, edge не пережимает.
RUN pnpm build \
 && find dist -name '*.map' -delete \
 && rm -f dist/config.js \
 && find dist -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' \) \
      -exec gzip -9 -k {} +

# ── runtime ─────────────────────────────────────────────────────────
FROM ${NGINX_IMAGE}

# Конфиг, входной скрипт и страницы — целиком свои: заглушки сайта, конфиг сервера и скрипты
# старта базового образа не остаются.
RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d /docker-entrypoint.d /docker-entrypoint.sh
COPY docker/nginx.conf docker/csp.txt /etc/nginx/
COPY --chmod=755 docker/nginx-entrypoint.sh /usr/local/bin/nginx-entrypoint.sh
COPY --from=build /app/dist /usr/share/nginx/html

ARG NGINX_IMAGE
ARG VERSION=dev
ARG REVISION=
LABEL org.opencontainers.image.version=$VERSION \
      org.opencontainers.image.revision=$REVISION \
      org.opencontainers.image.base.name=$NGINX_IMAGE

# Ключи env контракта с умолчаниями: входной скрипт проверяет их формат и пишет из них config.js.
ENV SENTRY_DSN= \
    SENTRY_ENVIRONMENT=production \
    RELEASE=$VERSION

# uid nginx базового образа; файлы образа ему только для чтения, пишет он лишь в /tmp.
USER 101:101
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --start-interval=1s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1

ENTRYPOINT ["nginx-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
