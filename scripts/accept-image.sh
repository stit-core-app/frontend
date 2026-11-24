#!/usr/bin/env sh
# Приёмка собранного образа кабинета до тега и push: состав образа, запуск по профилю контракта,
# значения env по ключам и ответы nginx — docs/reference/deployment.md § Контракт образа.
# Использование: pnpm accept:image <image> [port]
set -u

IMAGE=${1:-}
PORT=${2:-4380}
NAME=spa-accept-$$
BASE=http://127.0.0.1:$PORT
# Профиль запуска контракта: корень только для чтения, запись — в tmpfs /tmp, без capabilities.
HARD="--read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges"
# Ключи env контракта: ровно они попадают в config.js.
KEYS="SENTRY_DSN SENTRY_ENVIRONMENT RELEASE"
# Свойства CSP из SECURITY.md — литералом здесь, а не из docker/csp.txt: политику, ослабленную в репо,
# приёмка не пропускает. connect-src сверяется отдельно, без SENTRY_DSN и с ним; остальные директивы
# (img-src, font-src…) — дело форка.
CSP_MUST="default-src 'self'; script-src 'self'; style-src 'self'; form-action 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
# Заголовки безопасности, которые ставит edge хаба: у образа их нет.
EDGE_HEADERS='x-frame-options|x-content-type-options|referrer-policy|permissions-policy|strict-transport-security|x-xss-protection'
# Старт nginx — доли секунды; дольше — контейнер не поднялся.
UP_S=15
# Отказ на значении вне формата — до старта nginx, за доли секунды.
REFUSE_S=10
# Первая проба HEALTHCHECK — через секунду после старта (--start-interval, Docker Engine ≥ 25).
HEALTHY_S=35
# Сигнал остановки доходит до nginx — выход за доли секунды; если его съел входной скрипт, docker
# stop ждёт срок и добивает контейнер (код 137).
STOP_S=5
# Перевод строки — для шаблонов case и значений env.
nl='
'

if [ -z "$IMAGE" ]; then
  echo "usage: pnpm accept:image <image> [port]" >&2
  exit 2
fi

fails=0
# printf, а не echo: echo в dash разворачивает обратную косую черту в подписях значений.
fail() {
  printf '  ✗ %s\n' "$1"
  fails=$((fails + 1))
}
ok() { printf '  ✓ %s\n' "$1"; }

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT TERM

label() { docker image inspect -f "{{index .Config.Labels \"$1\"}}" "$IMAGE"; }
state() { docker inspect -f "{{.State.$1}}" "$NAME" 2>/dev/null; }
# Миллисекунды — от Node: у date в macOS нет %N.
now_ms() { node -e 'process.stdout.write(String(Date.now()))'; }

# start [аргументы docker run…] — поднять контейнер и дождаться ответа /healthz.
start() {
  cleanup
  docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" "$@" "$IMAGE" >/dev/null || return 1
  i=0
  while [ "$i" -lt $((UP_S * 4)) ]; do
    curl -sf -o /dev/null "$BASE/healthz" 2>/dev/null && return 0
    i=$((i + 1))
    sleep 0.25
  done
  docker logs "$NAME" 2>&1 | tail -n 5 | sed 's/^/  | /'
  return 1
}

# config [ключ] — поле window.__APP_CONFIG__ после исполнения /config.js, как в браузере; без ключа —
# список полей.
config() {
  curl -sf "$BASE/config.js" | node -e '
    const vm = require("node:vm")
    let code = ""
    process.stdin.on("data", (c) => (code += c))
    process.stdin.on("end", () => {
      const window = {}
      try {
        vm.runInNewContext(code, { window })
      } catch (error) {
        process.stdout.write(`<config.js не исполняется: ${error.message}>`)
        return
      }
      const config = window.__APP_CONFIG__ ?? {}
      const key = process.argv[1]
      if (!key) process.stdout.write(Object.keys(config).join(" "))
      else process.stdout.write(key in config ? String(config[key]) : "<нет ключа>")
    })' "${1:-}"
}

# head_of <путь> [аргументы curl…] — статус и заголовки ответа; имена заголовков — в нижнем регистре.
head_of() {
  path=$1
  shift
  curl -s --path-as-is -o /dev/null -D - "$@" "$BASE$path" | tr -d '\r' |
    awk 'NR == 1 { print; next } /:/ { i = index($0, ":"); print tolower(substr($0, 1, i - 1)) substr($0, i) }'
}
# field <заголовки> <имя> — значения заголовка, по строке на вхождение.
field() { printf '%s\n' "$1" | sed -n "s/^$2: *//p"; }
code_of() { printf '%s\n' "$1" | sed -n '1s/^HTTP[^ ]* \([0-9]*\).*/\1/p'; }
# page <путь> [аргументы curl…] — ответ — страница приложения (index.html сборки).
page() {
  path=$1
  shift
  curl -s --path-as-is "$@" "$BASE$path" | grep -q 'id="root"'
}

# directive <политика> <имя> — источники директивы через пробел. Как у браузера: регистр не важен, из
# повторов директивы действует первая.
directive() {
  printf '%s\n' "$1" | tr ';' '\n' |
    awk -v name="$2" '{ $0 = tolower($0); $1 = $1 } $1 == name { $1 = ""; print substr($0, 2); exit }'
}
# csp_bad <политика> <connect-src> — свойства CSP_MUST и connect-src, которых политика не держит; пусто —
# держит все.
csp_bad() {
  must="$CSP_MUST; connect-src $2"
  for name in $(printf '%s\n' "$must" | tr ';' '\n' | awk 'NF { print $1 }'); do
    got=$(directive "$1" "$name")
    want=$(directive "$must" "$name")
    [ "$got" = "$want" ] || printf ' %s «%s» вместо «%s»;' "$name" "$got" "$want"
  done
  # script-src-elem, style-src-attr и другие уточнения перекрывают script-src и style-src для своих загрузок.
  printf '%s\n' "$1" | tr ';' '\n' | awk '{ $0 = tolower($0) } $1 ~ /^(script|style)-src-/ { printf " уточнение %s;", $1 }'
  case $(printf '%s' "$1" | tr '[:upper:]' '[:lower:]') in *"'unsafe-"*) printf " 'unsafe-…' в политике;" ;; esac
}

# take <ключ> <значение> [подпись] — значение по формату: контейнер в профиле контракта стартует, и
# значение доходит до window.__APP_CONFIG__ как есть.
take() {
  shown=${3:-$2}
  # shellcheck disable=SC2086
  if ! start $HARD -e "$1=$2"; then
    fail "$1 «$shown» → контейнер не поднялся"
    return
  fi
  got=$(config "$1")
  [ "$got" = "$2" ] && ok "$1 «$shown» → старт, в конфиге как есть" || fail "$1 «$shown» → в конфиге «$got»"
}

# refuse <ключ> <значение> [подпись] — значение вне формата: контейнер выходит с кодом ≠ 0, не ответив ни
# на один запрос, и лог называет ключ.
refuse() {
  shown=${3:-$2}
  cleanup
  # shellcheck disable=SC2086
  docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" $HARD -e "$1=$2" "$IMAGE" >/dev/null || {
    fail "$1 «$shown» → docker run не создал контейнер"
    return
  }
  answered=no
  i=0
  while [ "$(state Running)" = true ] && [ "$i" -lt $((REFUSE_S * 4)) ]; do
    curl -sf -o /dev/null "$BASE/healthz" 2>/dev/null && answered=yes
    i=$((i + 1))
    sleep 0.25
  done
  code=$(state ExitCode)
  if [ "$(state Running)" = true ] || [ "$answered" = yes ]; then
    fail "$1 «$shown» → контейнер поднялся, ждали отказа"
  elif [ "$code" = 0 ]; then
    fail "$1 «$shown» → выход с кодом 0, ждали отказа"
  elif docker logs "$NAME" 2>&1 | grep -q "$1"; then
    ok "$1 «$shown» → отказ до старта: код $code, лог называет ключ"
  else
    fail "$1 «$shown» → код $code, но лог не называет $1"
  fi
}

# ignore <ключ> <значение> — ключ не из контракта: контейнер стартует, в конфиг ключ не попадает.
ignore() {
  # shellcheck disable=SC2086
  if ! start $HARD -e "$1=$2"; then
    fail "$1 «$2» → контейнер не поднялся"
    return
  fi
  got=$(config "$1")
  [ "$got" = "<нет ключа>" ] && ok "$1 «$2» → не ключ образа: старт, в конфиге ключа нет" ||
    fail "$1 «$2» → в конфиге «$got»"
}

echo "== образ =="
docker image inspect "$IMAGE" >/dev/null 2>&1 || {
  echo "нет образа $IMAGE — собери его сначала" >&2
  exit 2
}
echo "  размер: $(($(docker image inspect -f '{{.Size}}' "$IMAGE") / 1000000)) МБ, база: $(label org.opencontainers.image.base.name)"

user=$(docker image inspect -f '{{.Config.User}}' "$IMAGE")
case ${user%%:*} in
"" | 0 | root) fail "процесс образа — root (USER «$user»)" ;;
*) ok "процесс образа — не root: USER $user" ;;
esac

version=$(label org.opencontainers.image.version)
[ -n "$version" ] && ok "версия выпуска — в метке образа: $version" ||
  fail "нет метки org.opencontainers.image.version"

inside=$(docker run --rm --entrypoint sh "$IMAGE" -c '
  nginx -v 2>&1
  cd /usr/share/nginx/html || exit 0
  echo "maps $(find . -name "*.map" | wc -l)"
  echo "stubs $(ls 50x.html config.js 2>/dev/null | tr "\n" " ")"
  grep -q "src=\"/config.js\"" index.html 2>/dev/null && echo "index ok"
  echo "scripts $(find assets -name "*.js" 2>/dev/null | wc -l)"
  for f in $(find . -type f \( -name "*.html" -o -name "*.js" -o -name "*.css" -o -name "*.svg" -o -name "*.json" \)); do
    [ -f "$f.gz" ] || echo "plain $f"
  done
')
nginx=$(printf '%s\n' "$inside" | sed -n 's#^nginx version: nginx/##p')
# Stable-ветка nginx — чётный минор (1.30), mainline — нечётный (1.31).
minor=$(printf '%s\n' "$nginx" | cut -d. -f2)
case $minor in
*[!0-9]* | "") fail "версия nginx не прочитана: «$nginx»" ;;
*) [ $((minor % 2)) -eq 0 ] && ok "nginx $nginx — stable-ветка" || fail "nginx $nginx — не stable-ветка" ;;
esac
maps=$(printf '%s\n' "$inside" | sed -n 's/^maps //p' | tr -d ' ')
[ "$maps" = 0 ] && ok "в корне сайта нет карт исходников" || fail "в корне сайта карт исходников: ${maps:-?}"
stubs=$(printf '%s\n' "$inside" | sed -n 's/^stubs //p')
[ -z "${stubs% }" ] && ok "в корне сайта нет заглушек базового образа и config.js" ||
  fail "в корне сайта лишнее: $stubs"
printf '%s\n' "$inside" | grep -qx 'index ok' && ok "index.html сборки грузит /config.js" ||
  fail "index.html не грузит /config.js — это не страница сборки"
scripts=$(printf '%s\n' "$inside" | sed -n 's/^scripts //p' | tr -d ' ')
[ "${scripts:-0}" -gt 0 ] && ok "ассетов JS: $scripts" || fail "в assets/ нет JS"
plain=$(printf '%s\n' "$inside" | sed -n 's/^plain //p' | tr '\n' ' ')
[ -z "$plain" ] && ok "у каждого текстового файла сборки — сжатый .gz рядом" || fail "без .gz: $plain"

echo "== запуск: профиль контракта ($HARD) =="
# shellcheck disable=SC2086
if start $HARD; then
  ok "/healthz → 200"
else
  fail "контейнер профиля не ответил на /healthz за $UP_S с"
  echo
  echo "приёмка образа: $fails проверок не прошло"
  exit 1
fi

i=0
health=
while [ "$i" -lt $((HEALTHY_S * 4)) ]; do
  health=$(state 'Health.Status')
  [ "$health" = healthy ] && break
  i=$((i + 1))
  sleep 0.25
done
[ "$health" = healthy ] && ok "HEALTHCHECK образа — healthy" ||
  fail "HEALTHCHECK образа за $HEALTHY_S с: ${health:-нет проверки}"

uids=$(docker exec "$NAME" sh -c 'cat /proc/[0-9]*/status 2>/dev/null' | awk '/^Uid:/ { print $2 }' | sort -u | tr '\n' ' ')
case " $uids" in
*" 0 "*) fail "процессы контейнера от root (uid: $uids)" ;;
" ") fail "uid процессов контейнера не прочитаны" ;;
*) ok "процессы контейнера — uid $uids" ;;
esac

ports=
for hex in $(docker exec "$NAME" sh -c 'cat /proc/net/tcp /proc/net/tcp6 2>/dev/null' |
  awk '$4 == "0A" { n = split($2, a, ":"); print a[n] }' | sort -u); do
  ports="$ports $(printf '%d' "0x$hex")"
done
[ "$ports" = " 8080" ] && ok "слушает только 8080" || fail "слушает порты:${ports:- никаких} — ждали только 8080"

keys=$(config)
[ "$keys" = "$KEYS" ] && ok "в конфиге — ровно ключи контракта: $KEYS" || fail "ключи конфига «$keys» ≠ «$KEYS»"
dsn=$(config SENTRY_DSN)
environment=$(config SENTRY_ENVIRONMENT)
release=$(config RELEASE)
if [ -z "$dsn" ] && [ "$environment" = production ] && [ "$release" = "$version" ]; then
  ok "умолчания: SENTRY_DSN пуст, SENTRY_ENVIRONMENT production, RELEASE — версия образа"
else
  fail "умолчания конфига: SENTRY_DSN «$dsn», SENTRY_ENVIRONMENT «$environment», RELEASE «$release» (версия «$version»)"
fi

start_ms=$(now_ms)
docker stop -t 10 "$NAME" >/dev/null 2>&1
ms=$(($(now_ms) - start_ms))
code=$(state ExitCode)
if [ "$code" = 0 ] && [ "$ms" -lt $((STOP_S * 1000)) ]; then
  ok "остановка: сигнал дошёл до nginx, выход 0 за $ms мс"
else
  fail "остановка: код ${code:-?} за $ms мс — ждали 0 быстрее $STOP_S с"
fi

echo "== запуск без профиля =="
start && ok "/healthz → 200 и без --read-only и --tmpfs" || fail "без профиля контейнер не ответил на /healthz"

echo "== ответы (профиль контракта) =="
# shellcheck disable=SC2086
if ! start $HARD; then
  fail "контейнер профиля не ответил на /healthz"
else
  entry=$(curl -s "$BASE/" | grep -o '/assets/index-[A-Za-z0-9_-]*\.js' | head -n 1)
  css=$(curl -s "$BASE/" | grep -o '/assets/index-[A-Za-z0-9_-]*\.css' | head -n 1)
  [ -n "$entry" ] && [ -n "$css" ] || fail "index.html не называет entry-чанк и CSS сборки"

  # Все виды ответа: страница, запасной маршрут, ассет, 404, config.js, healthz, /api, dot-путь, /.well-known/.
  kinds="/ /index.html /some/deep/route $entry /assets/nope.js /config.js /healthz /favicon.svg /api/v1/session /.env /.well-known/nope"
  policy=$(field "$(head_of /)" content-security-policy)
  other=
  edge=
  for path in $kinds; do
    h=$(head_of "$path")
    [ "$(field "$h" content-security-policy)" = "$policy" ] || other="$other $path"
    printf '%s\n' "$h" | grep -qE "^($EDGE_HEADERS):" && edge="$edge $path"
  done
  case $policy in
  "") fail "у страницы нет CSP" ;;
  *"$nl"*) fail "CSP страницы — не один заголовок: «$policy»" ;;
  *) [ -z "$other" ] && ok "CSP — один заголовок, одна политика на каждом виде ответа: $kinds" ||
    fail "CSP не та, что у страницы, или её нет:$other" ;;
  esac
  bad=$(csp_bad "$policy" "'self'")
  [ -z "$bad" ] && ok "CSP — свойства SECURITY.md: $CSP_MUST; connect-src 'self'; без 'unsafe-…' и уточнений script-src-*, style-src-*" ||
    fail "CSP не держит свойства SECURITY.md:$bad"
  [ -z "$edge" ] && ok "X-Frame-Options и остальные заголовки безопасности edge образ не ставит" ||
    fail "заголовки edge в ответах образа:$edge"

  h=$(head_of /)
  [ "$(field "$h" server)" = nginx ] && ok "Server — без версии" || fail "Server: $(field "$h" server)"
  [ "$(field "$h" cache-control)" = no-cache ] && [ "$(field "$(head_of /some/deep/route)" cache-control)" = no-cache ] &&
    ok "index.html и запасной маршрут — Cache-Control: no-cache" ||
    fail "Cache-Control страницы: «$(field "$h" cache-control)»"
  h=$(head_of "$entry")
  if [ "$(field "$h" cache-control)" = "public, max-age=31536000, immutable" ] && [ -z "$(field "$h" expires)" ]; then
    ok "ассет — один Cache-Control: год и immutable"
  else
    fail "Cache-Control ассета: «$(field "$h" cache-control | tr '\n' '|')», Expires «$(field "$h" expires)»"
  fi
  h=$(head_of /assets/nope.js)
  [ "$(code_of "$h")" = 404 ] && [ -z "$(field "$h" cache-control)" ] &&
    ok "нет ассета — 404 без годового кеша" || fail "нет ассета: код $(code_of "$h"), Cache-Control «$(field "$h" cache-control)»"
  [ "$(field "$(head_of /config.js)" cache-control)" = no-store ] && ok "config.js — Cache-Control: no-store" ||
    fail "Cache-Control config.js: «$(field "$(head_of /config.js)" cache-control)»"

  gz=
  for path in / "$entry" "$css"; do
    h=$(head_of "$path" -H 'Accept-Encoding: gzip')
    [ "$(field "$h" content-encoding)" = gzip ] && field "$h" vary | grep -qi 'accept-encoding' || gz="$gz $path"
  done
  plainly=$(field "$(head_of "$entry")" content-encoding)
  [ -z "$gz" ] && [ -z "$plainly" ] && ok "сжатие: страница, JS и CSS — gzip с Vary по Accept-Encoding, без него — как есть" ||
    fail "сжатие: без gzip —$gz; без Accept-Encoding — «$plainly»"

  api=
  for method in GET POST PUT PATCH DELETE OPTIONS; do
    [ "$(code_of "$(head_of /api/v1/session -X "$method")")" = 404 ] || api="$api $method"
  done
  [ "$(code_of "$(head_of /api)")" = 404 ] || api="$api /api"
  page /api/v1/session && api="$api тело-страница"
  [ -z "$api" ] && ok "/api и /api/… любым методом — 404, а не страница" || fail "/api:$api"
  dots=
  for path in /.env /.git/config /assets/.hidden /.well-known /.well-known/ /.well-known/nope; do
    [ "$(code_of "$(head_of "$path")")" = 404 ] || dots="$dots $path"
  done
  [ -z "$dots" ] && ok "dot-пути и /.well-known/ без файла — 404, а не страница" || fail "не 404:$dots"

  h=$(head_of /assets)
  evil=$(field "$(head_of /assets -H 'Host: evil.example')" location)
  if [ "$(code_of "$h")" = 200 ] && [ -z "$(field "$h" location)" ] && [ -z "$evil" ] && page /assets; then
    ok "каталог без слеша — запасной маршрут без редиректа (и с чужим Host)"
  else
    fail "/assets: код $(code_of "$h"), Location «$(field "$h" location)», с чужим Host — «$evil»"
  fi
  page /some/deep/route && ok "запасной маршрут — страница приложения" || fail "/some/deep/route — не страница приложения"
  [ "$(field "$(head_of /healthz)" content-type)" = text/plain ] && ok "/healthz — один Content-Type: text/plain" ||
    fail "Content-Type /healthz: «$(field "$(head_of /healthz)" content-type | tr '\n' '|')»"
fi

# shellcheck disable=SC2086
if start $HARD -e SENTRY_DSN=https://k3y@glitchtip.example:8443/7; then
  bad=$(csp_bad "$(field "$(head_of /)" content-security-policy)" "'self' https://glitchtip.example:8443")
  [ -z "$bad" ] && ok "с SENTRY_DSN — connect-src 'self' https://glitchtip.example:8443, остальные свойства CSP те же" ||
    fail "CSP с SENTRY_DSN не держит свойства:$bad"
else
  fail "контейнер с SENTRY_DSN не поднялся"
fi

echo "== env: значения по ключам (профиль контракта) =="
# Кавычка и обратная косая черта — у каждого ключа отдельным значением, в остальном по формату: шаблон,
# который их пустит, краснит приёмку, а не исполняется в config.js.
take SENTRY_DSN '' 'пусто'
take SENTRY_DSN 'https://0123456789abcdef@o1.ingest.example.io/42'
take SENTRY_DSN 'https://k3y@glitchtip.example:8443/7'
refuse SENTRY_DSN 'https://k3y@o1.ingest"example.io/42' 'https://k3y@o1.ingest"example.io/42: кавычка'
refuse SENTRY_DSN 'https://k3y@o1.ingest\example.io/42' 'https://k3y@o1.ingest\example.io/42: обратная косая черта'
refuse SENTRY_DSN '//evil.example/1' '//evil.example/1: без схемы'
refuse SENTRY_DSN 'http://k3y@o1.ingest.example.io/42' 'http://…: не https'
refuse SENTRY_DSN 'https://pub:secret@o1.ingest.example.io/42' 'https://pub:secret@…: секрет в DSN'
refuse SENTRY_DSN '</script><script>alert(1)</script>'
refuse SENTRY_DSN 'https://k3y@o1.ingest.example.io/42"; window.__pwned = "yes"; "' 'DSN"; window.__pwned = …'
take SENTRY_ENVIRONMENT 'staging'
take SENTRY_ENVIRONMENT 'prod-eu.2_b'
refuse SENTRY_ENVIRONMENT 'a"b' 'a"b: кавычка'
refuse SENTRY_ENVIRONMENT 'a\b' 'a\b: обратная косая черта'
refuse SENTRY_ENVIRONMENT '' 'пусто'
refuse SENTRY_ENVIRONMENT 'prod uction' 'prod uction: пробел'
refuse SENTRY_ENVIRONMENT "prod${nl}x" 'prod⏎x: перевод строки'
refuse SENTRY_ENVIRONMENT '$(id)'
take RELEASE 'v1.2.3'
take RELEASE 'v1.2.3-rc.1+build.7'
refuse RELEASE 'a"b' 'a"b: кавычка'
refuse RELEASE 'a\b' 'a\b: обратная косая черта'
refuse RELEASE '' 'пусто'
refuse RELEASE 'v1.0 "beta"'
refuse RELEASE "line1${nl}line2" 'line1⏎line2'
refuse RELEASE '$(id)`whoami`'
refuse RELEASE 'v1", "PWNED": (window.__pwned = "yes"), "Z": "' 'v1", "PWNED": (…), …: выражение JS'
ignore API_MODE mock
ignore API_BASE_URL '//evil.example/api'

echo
if [ "$fails" -gt 0 ]; then
  echo "приёмка образа: $fails проверок не прошло"
  exit 1
fi
echo "приёмка образа: всё зелёное"
