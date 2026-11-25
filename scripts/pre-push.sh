#!/usr/bin/env bash
# pre-push — скрипт lefthook (lefthook.yml, .lefthook/pre-push/pre-push.sh): CI нет — это последний рубеж, и вердикт —
# про то, что уходит в remote. Каждый пушимый коммит, которого ещё нет в ветках remote, судится по отдельности: файл
# секрета в его дереве — отказ (remote получает и промежуточный коммит, чей секрет убрал следующий), сообщение —
# commitlint репо. Затем верхний коммит каждого ref — pnpm check в свежей рабочей копии с установкой из его
# lock-файла: незакоммиченная правка и забытый git add на вердикт не влияют, lock-файл не по package.json — отказ
# установки.
#
# Копия — рядом с репо, на его диске: /tmp бывает в памяти, а внутри репо Node нашёл бы пакеты в его node_modules
# (поиск идёт вверх по каталогам) — и пакет, которого lock-файл коммита не ставит, прошёл бы гейт.
#
# Обход — только руками человека (git push --no-verify); из сессии Claude его блокирует .claude/hooks/guard-bash.sh.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
# Хук git экспортирует GIT_DIR и соседей: в рабочей копии гейта они указали бы не туда.
# shellcheck disable=SC2046 # имена переменных — отдельными словами
unset $(git rev-parse --local-env-vars)

copy=""
cleanup() {
  [ -z "$copy" ] || git -C "$root" worktree remove --force "$copy" 2>/dev/null || rm -rf "$copy"
  copy=""
}
trap cleanup EXIT

# stdin: <local ref> <local sha> <remote ref> <remote sha> на каждый пушимый ref. Терминал вместо них — скрипт без
# use_stdin (lefthook.yml): refs не пришли, и пустой ввод пропустил бы push без гейта.
if [ -t 0 ]; then
  echo "pre-push: refs пушимого не пришли на stdin — у скрипта pre-push в lefthook.yml нет use_stdin"
  exit 1
fi
refs=$(cat)

# Секрет — файл окружения (.env, .env.local, .env.production) или ключа (*.pem, *.key), но не шаблон *.example;
# регистр имени не важен. Тот же перечень закрывает .gitignore.
secret='(^|/)\.env(\.[^/]*)?$|\.(pem|key)$'
example='\.example$'
judged=" "
while read -r _ local_sha _ remote_sha; do
  [[ -n $local_sha && ! $local_sha =~ ^0+$ ]] || continue # удаление ref: судить нечего
  known=(--remotes)
  if [[ ! $remote_sha =~ ^0+$ ]] && git cat-file -e "$remote_sha^{commit}" 2>/dev/null; then
    known+=("$remote_sha")
  fi
  for c in $(git rev-list --reverse "$local_sha" --not "${known[@]}"); do
    [[ $judged == *" $c "* ]] && continue
    judged+="$c "
    short=$(git rev-parse --short "$c")
    found=$(git ls-tree -r -z --name-only "$c" | grep -zEi "$secret" | grep -zvEi "$example" | tr '\0' ' ' || true)
    if [ -n "$found" ]; then
      echo "pre-push: коммит $short несёт файл секрета: ${found% }"
      echo "  убери файл из самого коммита (git rebase -i, edit, git rm --cached <файл>): коммит, который его"
      echo "  удаляет, секрета не прячет — remote получает историю целиком"
      exit 1
    fi
    if ! out=$(git log -1 --format=%B "$c" | "$root/node_modules/.bin/commitlint" --cwd "$root" 2>&1); then
      echo "pre-push: коммит $short — сообщение не по commitlint:"
      sed 's/^/  /' <<<"$out"
      echo "  поправь сообщение (git rebase -i, reword) и пушь снова"
      exit 1
    fi
  done
done <<<"$refs"

# Копия прогона, который убили (SIGKILL, OOM), остаётся рядом с репо: живая — у процесса с PID в имени.
parent=$(dirname "$root")
name=.$(basename "$root").pre-push
for old in "$parent/$name".*; do
  pid=${old##*.}
  [[ -d $old && $pid =~ ^[0-9]+$ ]] && ! kill -0 "$pid" 2>/dev/null || continue
  git -C "$root" worktree remove --force "$old" 2>/dev/null || rm -rf "$old"
done
git -C "$root" worktree prune

checked=" "
while read -r local_ref local_sha _ _; do
  [[ -n $local_sha && ! $local_sha =~ ^0+$ ]] || continue
  commit=$(git rev-parse "$local_sha^{commit}")
  [[ $checked == *" $commit "* ]] && continue # ветка и тег на одном коммите — один прогон
  checked+="$commit "
  short=$(git rev-parse --short "$commit")
  copy="$parent/$name.$$"
  git -C "$root" worktree add --detach --quiet "$copy" "$commit"
  echo "pre-push: $local_ref — pnpm check в свежей рабочей копии $short"
  # Скрипты пакетов гейту не нужны, а prepare поставил бы хуки из копии; stdin гейта — не список ref.
  if ! (cd "$copy" && pnpm install --frozen-lockfile --prefer-offline --ignore-scripts) </dev/null; then
    echo "pre-push: установка из lock-файла $short не прошла — lock-файл не по package.json или пакета нет"
    exit 1
  fi
  if ! (cd "$copy" && pnpm check) </dev/null; then
    echo "pre-push: pnpm check на $short красный — push отклонён"
    exit 1
  fi
  cleanup
done <<<"$refs"
