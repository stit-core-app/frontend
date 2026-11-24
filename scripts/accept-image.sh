#!/usr/bin/env sh
# Приёмка собранного образа кабинета до тега и push (шаг pnpm release): состав образа и запуск по
# профилю контракта — docs/reference/deployment.md § Контракт образа.
# Использование: pnpm accept:image <image> [port]
set -u

IMAGE=${1:-}
PORT=${2:-4380}
NAME=spa-accept-$$
BASE=http://127.0.0.1:$PORT
# Профиль запуска контракта: корень только для чтения, запись — в tmpfs /tmp, без capabilities.
HARD="--read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges"
# Старт nginx — доли секунды; дольше — контейнер не поднялся.
UP_S=15
# Первая проба HEALTHCHECK — через секунду после старта (--start-interval, Docker Engine ≥ 25).
HEALTHY_S=35
# Сигнал остановки доходит до nginx — выход за доли секунды; если его съел входной скрипт, docker
# stop ждёт срок и добивает контейнер (код 137).
STOP_S=5

if [ -z "$IMAGE" ]; then
  echo "usage: pnpm accept:image <image> [port]" >&2
  exit 2
fi

fails=0
fail() {
  echo "  ✗ $1"
  fails=$((fails + 1))
}
ok() { echo "  ✓ $1"; }

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

label() { docker image inspect -f "{{index .Config.Labels \"$1\"}}" "$IMAGE"; }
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

# config_value <ключ> — поле window.__APP_CONFIG__ после исполнения /config.js, как в браузере.
config_value() {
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
      const value = window.__APP_CONFIG__?.[process.argv[1]]
      process.stdout.write(value === undefined ? "<нет ключа>" : String(value))
    })' "$1"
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
  health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$NAME" 2>/dev/null)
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

release=$(config_value RELEASE)
[ "$release" = "$version" ] && ok "RELEASE конфига — версия образа" ||
  fail "RELEASE конфига «$release» ≠ версии образа «$version»"

start_ms=$(now_ms)
docker stop -t 10 "$NAME" >/dev/null 2>&1
ms=$(($(now_ms) - start_ms))
code=$(docker inspect -f '{{.State.ExitCode}}' "$NAME" 2>/dev/null)
if [ "$code" = 0 ] && [ "$ms" -lt $((STOP_S * 1000)) ]; then
  ok "остановка: сигнал дошёл до nginx, выход 0 за $ms мс"
else
  fail "остановка: код ${code:-?} за $ms мс — ждали 0 быстрее $STOP_S с"
fi

echo "== запуск без профиля =="
start && ok "/healthz → 200 и без --read-only и --tmpfs" || fail "без профиля контейнер не ответил на /healthz"

echo
if [ "$fails" -gt 0 ]; then
  echo "приёмка образа: $fails проверок не прошло"
  exit 1
fi
echo "приёмка образа: всё зелёное"
