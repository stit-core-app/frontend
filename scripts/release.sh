#!/usr/bin/env sh
# Выпуск кабинета одной командой: preflight → гейт → образ из коммита HEAD (база — digest её тега на
# момент выпуска) → приёмка образа → аннотированный тег → push образа → INFRA-HANDOFF для хаба.
# Отказ на любом шаге до тега — тега нет.
#
#   pnpm release vX.Y.Z               с main, чистое дерево; подтверждение y в TTY или RELEASE_YES=1
#   DRY_RUN=1 pnpm release vX.Y.Z     репетиция до тега: гейт, сборка, приёмка, handoff; ветку не
#                                     проверяет, тега и push нет
#   IMAGE=<путь> pnpm release vX.Y.Z  свой путь образа вместо пути из origin (зеркало registry, репетиция)
#
# Зона репо — образ в registry. Выкатка — make bump в хабе <org>/infra, отсюда не запускается.
set -eu
cd "$(dirname "$0")/.."

fail() {
  echo "release: $1" >&2
  exit 2
}

VERSION=${1:-}
printf '%s\n' "$VERSION" | grep -Eqx 'v[0-9]+\.[0-9]+\.[0-9]+' ||
  fail "версия «$VERSION» — не vX.Y.Z (pnpm release vX.Y.Z; :latest и :edge не выпускаются)"
DRY=${DRY_RUN:-}

# Путь образа — <host>/<org>/<репо> из origin: у каждого репо орги свой путь. Userinfo origin (токен
# https) в путь не идёт; порт https — порт registry Gitea, порт ssh к registry не относится.
if [ -z "${IMAGE:-}" ]; then
  origin=$(git remote get-url origin 2>/dev/null || true)
  IMAGE=$(printf '%s\n' "${origin%.git}" | tr '[:upper:]' '[:lower:]' | sed -nE \
    -e 's#^https?://([^@/]*@)?([^/]+)/([^/]+)/([^/]+)$#\2/\3/\4#p' -e t \
    -e 's#^(ssh://)?([^@/]+@)?([^:/]+)(:[0-9]+)?[:/]([^/]+)/([^/]+)$#\3/\5/\6#p')
  [ -n "$IMAGE" ] || fail "путь образа берётся из origin (<host>:<org>/<репо>), а origin — «${origin:-нет}»"
fi
REF=$IMAGE:$VERSION
# Хаб выкатывает сервис по имени репо: make bump SVC=<репо>, тег — <РЕПО>_TAG.
SVC=${IMAGE##*/}
ORG=$(printf '%s\n' "$IMAGE" | awk -F/ 'NF >= 3 { print $(NF - 1) }')

echo "== preflight =="
for tool in git docker curl node pnpm; do
  command -v "$tool" >/dev/null 2>&1 || fail "нет $tool — он нужен выпуску"
done
docker info >/dev/null 2>&1 || fail "docker не отвечает — он собирает и принимает образ"
docker buildx version >/dev/null 2>&1 || fail "нет docker buildx — им выпуск берёт digest базы"
[ -z "$(git status --porcelain)" ] ||
  fail "рабочее дерево грязное: образ собирается из HEAD, а гейт — по дереву; закоммить правки"
if [ -z "$DRY" ]; then
  branch=$(git rev-parse --abbrev-ref HEAD)
  [ "$branch" = main ] || fail "ветка «$branch» — выпуск только с main"
  if git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null; then
    [ "$(git rev-parse "$VERSION^{commit}")" = "$(git rev-parse HEAD)" ] || fail "тег $VERSION уже стоит не на HEAD"
    [ "$(git cat-file -t "$VERSION")" = tag ] || fail "тег $VERSION на HEAD — не аннотированный: git tag -a"
  fi
  other=$(git tag --points-at HEAD --list 'v*' | grep -vx "$VERSION" || true)
  [ -z "$other" ] || fail "на HEAD уже есть тег версии $other"
fi
revision=$(git rev-parse HEAD)
echo "  $REF из $(git rev-parse --short HEAD)${DRY:+ — репетиция: тега и push не будет}"

if [ -z "$DRY" ]; then
  if [ "${RELEASE_YES:-}" = 1 ]; then
    echo "  RELEASE_YES=1 — без вопроса"
  else
    printf 'Выпустить %s → %s? [y/N] ' "$VERSION" "$REF"
    read -r answer || answer=
    case $answer in y | Y) ;; *) fail "отменено: нет подтверждения" ;; esac
  fi
fi

echo "== гейт: pnpm check =="
pnpm check

echo "== образ из коммита HEAD =="
# База — тег из Dockerfile, закреплённый digest-ом на момент выпуска: образ знает, из чего собран.
base=$(sed -n 's/^ARG NGINX_IMAGE=//p' docker/Dockerfile)
digest=$(docker buildx imagetools inspect "$base" --format '{{.Manifest.Digest}}') ||
  fail "digest базы $base не получен — нужна сеть к registry базы"
context=$(mktemp -d)
trap 'rm -rf "$context"' EXIT
git archive --format=tar HEAD | tar -x -C "$context"
# ~/.npmrc оператора — секрет сборки для приватного npm-registry; без файла флаг не нужен.
set --
[ -f "$HOME/.npmrc" ] && set -- --secret "id=npmrc,src=$HOME/.npmrc"
docker build --pull "$@" -f "$context/docker/Dockerfile" \
  --build-arg VERSION="$VERSION" \
  --build-arg REVISION="$revision" \
  --build-arg NGINX_IMAGE="$base@$digest" \
  -t "$REF" "$context"

echo "== приёмка образа =="
sh scripts/accept-image.sh "$REF"

if [ -n "$DRY" ]; then
  pushed="— после push (репетиция)"
else
  echo "== тег и push =="
  git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null || git tag -a "$VERSION" -m "release $VERSION"
  [ "$(git cat-file -t "$VERSION")" = tag ] && [ "$(git rev-parse "$VERSION^{commit}")" = "$revision" ] ||
    fail "тег $VERSION — не аннотированный тег на HEAD"
  docker push "$REF"
  pushed=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$REF" | grep "^$IMAGE@" | head -n 1)
fi

# Ключи env образа — строки check входного скрипта; новые — те, которых не было в прошлом теге.
keys() { sed -n 's/^check \([A-Z][A-Z0-9_]*\) .*/\1/p'; }
contract() { awk '/^## / { on = ($0 == "## Контракт образа") } on'; }
prev=$(git describe --tags --abbrev=0 --match 'v[0-9]*' --exclude "$VERSION" HEAD 2>/dev/null || true)
echo
echo "=== INFRA HANDOFF · ${ORG:-<org>}/$SVC $VERSION ==="
echo "WHAT:   новый образ $REF"
echo "        digest $pushed; база $base@$digest; коммит $revision"
if [ -z "$prev" ]; then
  echo "ACTION: в <org>/infra — первый выпуск кабинета на среде: DNS app.<DOMAIN> → сервис $SVC в стеке"
  echo "        по контракту образа (docs/reference/deployment.md § Контракт образа) → бэкенду"
  echo "        HTTP_CORS_ORIGINS=https://app.<DOMAIN> → $SVC в COMPOSE_PROFILES →"
  echo "        make bump SVC=$SVC TAG=$VERSION → make status"
  echo "ENV:    $(keys <docker/nginx-entrypoint.sh | tr '\n' ' ')— ключи контракта; кто задаёт — таблица Env"
  echo "PROXY:  /api адреса кабинета → backend; заголовки безопасности, кроме CSP, ставит edge"
else
  new=$(for key in $(keys <docker/nginx-entrypoint.sh); do
    git show "$prev:docker/nginx-entrypoint.sh" 2>/dev/null | keys | grep -qx "$key" || printf '%s ' "$key"
  done)
  echo "ACTION: в <org>/infra: make bump SVC=$SVC TAG=$VERSION"
  echo "ENV:    ${new:-—}"
  if [ "$(git show "$prev:docs/reference/deployment.md" 2>/dev/null | contract)" = "$(contract <docs/reference/deployment.md)" ]; then
    echo "PROXY:  — (контракт образа тот же, что в $prev)"
  else
    echo "PROXY:  контракт образа изменился с $prev — git diff $prev $revision -- docs/reference/deployment.md"
  fi
fi
echo "RISK:   —"
echo "==="
plans=$(bash scripts/validate-plan.sh --handoff)
[ -z "$plans" ] || printf '\nHandoff активных планов:\n%s\n' "$plans"

echo
if [ -n "$DRY" ]; then
  echo "release: репетиция $VERSION прошла — тега и push не было"
else
  echo "release: тег локальный — в origin его отправляет оператор: git push origin $VERSION"
  echo "=== STOP: образ в registry; выкатка — в <org>/infra ==="
fi
