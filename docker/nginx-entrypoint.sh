#!/bin/sh
# Старт образа: config.js из env контейнера — в /tmp/runtime (корень образа только для чтения),
# затем процесс отдаётся команде: exec — сигнал остановки контейнера доходит до nginx.
set -eu

OUT=/tmp/runtime
mkdir -p "$OUT"

cat > "$OUT/config.js" <<EOF
window.__APP_CONFIG__ = {
  API_BASE_URL: "${API_BASE_URL:-/api}",
  API_MODE: "${API_MODE:-real}",
  SENTRY_DSN: "${SENTRY_DSN:-}",
  SENTRY_ENVIRONMENT: "${SENTRY_ENVIRONMENT:-production}",
  RELEASE: "${RELEASE:-unknown}"
};
EOF

echo "runtime config injected → $OUT/config.js"
exec "$@"
