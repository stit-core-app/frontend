#!/bin/sh
# Старт образа. Каждый ключ env — по формату контракта (docs/reference/deployment.md § Контракт образа):
# значение вне формата — код 1 и имя ключа до старта nginx, хаб видит, что контейнер не поднялся, и
# остаётся на прежнем теге. config.js и строка CSP пишутся только из проверенных значений — в
# /tmp/runtime (корень образа только для чтения); затем процесс отдаётся nginx: exec — сигнал
# остановки доходит до него.
set -eu

RUNTIME=/tmp/runtime

fail() {
  echo "nginx-entrypoint: $1" >&2
  exit 1
}

nl='
'
# check <ключ> <значение> <ERE> — значение целиком по шаблону ключа, одной строкой. В шаблонах нет
# кавычки, обратной косой черты, < и пробела: значение не выходит из своей строки в config.js и CSP.
check() {
  case $2 in *"$nl"*) fail "$1: перевод строки в значении" ;; esac
  printf '%s\n' "$2" | grep -Eqx "$3" || fail "$1: значение вне формата $3"
}

SENTRY_DSN=${SENTRY_DSN-}
check SENTRY_DSN "$SENTRY_DSN" '(https://[A-Za-z0-9]+@[A-Za-z0-9.-]+(:[0-9]+)?/[0-9]+)?'
check SENTRY_ENVIRONMENT "${SENTRY_ENVIRONMENT-}" '[A-Za-z0-9._-]+'
check RELEASE "${RELEASE-}" '[A-Za-z0-9._+-]+'

mkdir -p "$RUNTIME" 2>/dev/null || fail "нет записи в /tmp — профиль запуска контракта: tmpfs /tmp"
cat >"$RUNTIME/config.js" <<EOF
window.__APP_CONFIG__ = {
  SENTRY_DSN: "$SENTRY_DSN",
  SENTRY_ENVIRONMENT: "$SENTRY_ENVIRONMENT",
  RELEASE: "$RELEASE"
};
EOF

# CSP — политика образа, connect-src — плюс origin приёмника ошибок, если DSN задан.
connect="'self'"
if [ -n "$SENTRY_DSN" ]; then
  host=${SENTRY_DSN#*@}
  connect="$connect https://${host%%/*}"
fi
policy=$(sed "s#connect-src 'self'#connect-src $connect#" /etc/nginx/csp.txt)
printf 'add_header Content-Security-Policy "%s" always;\n' "$policy" >"$RUNTIME/csp.conf"

echo "nginx-entrypoint: env по контракту — RELEASE $RELEASE, SENTRY_ENVIRONMENT $SENTRY_ENVIRONMENT, connect-src $connect"
exec "$@"
