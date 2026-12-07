---
name: upgrade
description: Обновить обвязку SPA из канонического шаблона spa-frontend-template — правила, обновляемые скиллы, скрипты гейта, негативные фикстуры, конфиги линтеров/сборки, docker и стационарные доки по списку .template/paths (плюс правки кода форка по запросу PATHS из разделов «Безопасность» и «Платформа») до тега шаблона vX.Y.Z через pnpm template:update. Используй, когда просят подтянуть обновления шаблона, когда pnpm template:update (--status или --remote) или /smartdev показывает тег шаблона новее .template/version, или у старого форка ещё нет .template/version.
---

# Skill: upgrade

Подтягивает улучшения из канонического шаблона `spa-frontend-template` в развёрнутый форк через
трёхстороннее слияние git (`pnpm template:update`, `scripts/template-update.sh`):

- **Обвязка шаблона** (`.template/paths`) — `.template`, `AGENTS.md`, `.claude/{hooks,rules,settings.json}`,
  `.agents/rules`, 8 постоянных скиллов в `.claude/skills/<имя>` и `.agents/skills/<имя>` (без
  `stack-deep-dive/state` и без одноразовых скиллов онбординга `init-service` и `de-template`, чтобы
  в развёрнутых форках не воскрешались удалённые скиллы и не возникали битые симлинки), скрипты
  обвязки в `scripts/` (без `scripts/mutants.txt` форка), `.gate-fixtures`, `biome-plugins`,
  `docker`, конфиги сборки/линтеров/Vitest/lefthook, `.gitleaks.toml`, `SECURITY.md` и стационарные
  доки (`docs/README.md`, `docs/contributing.md`, `docs/reference`, `docs/stack/README.md`,
  `docs/stack/_templates`).
- **Код и артефакты форка** (вне `.template/paths`) — продуктовые слайсы `src/`, смоук `e2e/`,
  спецификация мутаций `scripts/mutants.txt`, `README.md`, `CLAUDE.md`, заполненные `docs/stack/*.md`,
  `public/`, `package.json`, `pnpm-lock.yaml`. Важные исправления шаблона в этих путях перечисляются
  в разделах `Безопасность:` и `Платформа:` аннотации тега: форк забирает их тем же переносом через
  `PATHS='<пути>'` или осознанно отклоняет (`PATHS=-`) с причиной в теле коммита.

Теги шаблона `vX.Y.Z` хранятся в форке изолированно в `refs/template/v*` и не пересекаются с
релизными тегами самого кабинета (`refs/tags/v*`).

## Когда применять

- Задача пользователя или фаза программы хаба `<org>/infra`: «подтяни обвязку шаблона до `vX.Y.Z`».
- `/smartdev`, `pnpm template:update --status` или `pnpm template:update --remote` показывает:
  `в шаблоне новее: vX.Y.Z → pnpm template:update` — предложи обновление пользователю.
- У старого форка ещё нет `.template/version` — см. «Первый перенос у форка без версии».

Перенос затрагивает `docker/*`, `scripts/`, конфиги гейта и `.claude/` — запускай только по задаче
или с явного подтверждения пользователя (`CLAUDE.md § Границы`).

## Когда НЕ применять

- На каноническом репозитории шаблона (`origin` — `stit-core/spa-frontend-template`,
  `pnpm template:update --status` печатает `канон шаблона`): шаблон сам является источником обвязки.

## Процедура обновления

### 0. Проверить remote `template`

Remote шаблона должен быть подключён с `--no-tags` и закрытым push (чтобы случайный push проекта не
ушёл в шаблон и публичное зеркало):

```bash
git remote get-url template >/dev/null 2>&1 ||
  git remote add --no-tags template git@git.stit.tech:stit-core/spa-frontend-template.git
git remote set-url --push template no_push
```

### 1. Просмотреть новые теги и аннотации

```bash
pnpm template:update
```

Команда скачает теги шаблона в `refs/template/v*`, покажет текущую версию `.template/version`, базу
переноса и аннотации всех новых тегов без изменения рабочего дерева. Формат разделов аннотации —
`docs/contributing.md § Версия обвязки`.

### 2. Решить пункты `Безопасность` и `Платформа` до переноса

Внимательно прочитай и продумай разделы `Безопасность:` и `Платформа:` всех тегов интервала до
целевого `TO`: после обновления `.template/version` на `TO` движок этот интервал повторно не
предложит.

- Нужные пути вне `.template/paths` передай в `PATHS='<пути из аннотаций>'` (файл, каталог или
  `:(exclude)<путь>`).
- Если ни один пункт кода форка не нужен — передай `PATHS=-`.
- Без `PATHS` при наличии пунктов `Безопасность` / `Платформа` скрипт откажет и выведет их список.
  Фиксы `Безопасность` отклоняются только с веской причиной.

### 3. Выполнить перенос

На чистом рабочем дереве:

```bash
pnpm template:update TO=vX.Y.Z PATHS='<пути или ->'
```

Первый перенос форка идёт от коммита шаблона, из которого создан форк (по совпадению git-tree первого
коммита), последующие — от `.template/version`. Изменения попадают в индекс (`git diff --cached`),
`.template/version` обновляется:

- **Конфликты (`UU`, `AA` в `git status`)** — шаблон и форк правили одно место: сведи обе правки по
  смыслу и выполни `git add`.
- **«нет в форке — не тронуты»** — файл, удалённый форком, который шаблон обновил. Если он не
  нужен — ничего делать не надо; если нужен — возьми из `git show refs/template/vX.Y.Z:<путь>`.
- **«шаблон удалил, форк менял»** — удали через `git rm` или оставь как собственный файл форка.

### 4. Пройти шаги аннотаций (`Breaking`, `Гейт`, `Эталон`) и сверить слои

- Выполни миграции из `Breaking:` (в том числе точечные обновления `package.json`, `CLAUDE.md` или
  новых проверок из `Гейт:`), удаляя устаревшие конфиги и мёртвые хвосты тем же коммитом.
- Если через `PATHS` переносились модули `src/shared` или `src/app`, сверь якоря блоков мутаций в
  `scripts/mutants.txt` с `git show refs/template/vX.Y.Z:scripts/mutants.txt` (`pnpm mutate:check`).
- Раздел `Эталон:` описывает правки учебных слайсов (`.template/face`) — развёрнутому форку их
  переносить не нужно.
- Если обновились `docker/*` или `docs/reference/deployment.md § Контракт образа`, оформи блок
  `/infra-handoff` для следующего выпуска в `<org>/infra`.

### 5. Обновить зависимости и прогнать полный гейт

```bash
pnpm install
pnpm check
```

Если сменилось фактическое покрытие тестов, актуализируй пороги храповика в `vitest.config.ts`
(правило `tests-pipeline § Покрытие`). Проверь отсутствие битых симлинков в `.agents/` и тихих
ошибок консоли.

### 6. Закоммитить перенос

Коммит `chore(template): обвязка vX.Y.Z`. В теле коммита перечисли ручные правки и решение по каждому
пункту `Безопасность` и `Платформа` интервала:
- `перенесено: <пункт> (PATHS)`
- `отклонено: <пункт> — <причина>`

---

### Отмена переноса

Прервать незакоммиченный перенос — `git restore --source=HEAD --staged --worktree -- .` (`reset --hard`
и `clean -f` закрыты в `permissions.deny`). Закоммиченный перенос откатывается через `git revert`.

## Первый перенос у форка без версии

Если форк создан до появления `.template/version` и `scripts/template-update.sh`, запусти движок
напрямую из целевого тега шаблона (он сам найдёт базу по дереву первого коммита форка и принесёт
`.template/`):

```bash
git remote get-url template >/dev/null 2>&1 ||
  git remote add --no-tags template git@git.stit.tech:stit-core/spa-frontend-template.git
git remote set-url --push template no_push
git fetch --no-tags template 'refs/tags/v*:refs/template/v*'
bash <(git show refs/template/vX.Y.Z:scripts/template-update.sh) TO=vX.Y.Z PATHS='<пути или ->'
```

Если форк правили ещё до первого коммита («базы нет»), укажи базу по дате первого коммита форка:
`FROM=$(git rev-list -1 --before="$(git log --reverse --format=%cI | head -1)" template/main)`
(после `git fetch --no-tags template main:refs/remotes/template/main`). Далее — шаги 4–6.

## Anti-patterns

- ❌ `git fetch template --tags` или remote без `--no-tags` — теги шаблона смешаются с релизами SPA.
- ❌ Ручное копирование файлов шаблона поверх форка — локальные правки пропадут без слияния.
- ❌ `git add` файлов с неразрешёнными маркерами конфликта `<<<<<<<` / `>>>>>>>`.
- ❌ Оставлять пункты `Безопасность` и `Платформа` без строки «перенесено / отклонено» в коммите.
