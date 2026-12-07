# Contributing — устройство обвязки и версионирование шаблона

Этот документ описывает агентскую и проверочную обвязку репозитория (наследуется форком при
развороте и обновляется через `pnpm template:update`).

## Структура обвязки

Обвязка единым образом поддерживает `Claude Code, Codex, Antigravity`: системное ядро `CLAUDE.md`
подключено симлинком `AGENTS.md -> CLAUDE.md`, а правила и скиллы из `.claude/` продублированы
симлинками в `.agents/`.

```text
CLAUDE.md            # операционное ядро и маршрутизатор
AGENTS.md            # симлинк -> CLAUDE.md для Codex, Antigravity и других клиентов
.claude/
├─ rules/            # правила по темам (в Claude Code подгружаются по `paths`, forward-only — всегда)
├─ skills/           # 8 процедур кабинета: smartdev, plan, stack-deep-dive,
│                    #   scaffold, triage-failure, infra-handoff, release, upgrade
├─ plans/            # активные планы <slug>.md и backlog.md (скилл /plan)
├─ hooks/            # guard-bash.sh — PreToolUse(Bash): блокировка обхода git-хуков и force-push
└─ settings.json     # настройки сессии: autoMemoryEnabled: false, permissions.deny и guard-хук
.agents/
├─ rules/            # симлинки -> ../../.claude/rules/*
└─ skills/           # симлинки -> ../../.claude/skills/*
.template/
├─ version           # текущая версия обвязки шаблона (vX.Y.Z)
├─ paths             # обновляемые пути обвязки для pnpm template:update
└─ face              # маркеры и учебные слайсы шаблона, которые снимает /de-template
```

## Что контролирует машина

| Контур | Где задан | Что гарантирует |
|---|---|---|
| гейт | `pnpm check` (`CLAUDE.md § Гейт`) | форма планов, совпадение lockfile, свежесть генерации маршрутов и MSW, якоря мутаций, три контура TypeScript, Biome + ESLint (0 предупреждений и подавлений), Vitest с порогами покрытия, Steiger, самопроверка `.gate-fixtures/` (`pnpm check:gate`), prod-сборка, бюджеты `size-limit` и смоук Playwright + `axe` |
| приёмка образа | `pnpm accept:image` | работа nginx от `uid 101` (`read_only`, `tmpfs: /tmp`, `cap_drop: ALL`, `no-new-privileges`), валидация runtime env до старта, строгая CSP и кеш на каждом виде ответа |
| git-хуки | `lefthook.yml` (`prepare`) | `pre-commit` — последовательно Biome, ESLint, типы, Steiger, планы; `commit-msg` — commitlint; `pre-push` — проверка секретов, заголовков коммитов и полный `pnpm check` в свежей рабочей копии |
| guard-хук | `.claude/hooks/guard-bash.sh` | отвергает `git commit -n`, `--no-veri…`, force-push, `push --mirror`, `core.hooksPath`, переменные `LEFTHOOK*`, `lefthook uninstall` и запись в `.git/hooks` / `lefthook-local` (сценарии — `.gate-fixtures/guard.json`) |
| `permissions.deny` | `.claude/settings.json` | закрывает обходы хуков, разрушительные git/fs/docker-команды (`reset --hard`, `clean -f`, `rm -rf`, `down -v`, `docker volume rm`), публикацию пакетов, чтение и правку секретов (`.env*`, `.agent-session*`, `*.pem`, `*.key`) и модификацию `.git/hooks` |

## Правила, скиллы и память

- **Правила** (`.claude/rules/<topic>.md`, симлинки `.agents/rules/<topic>.md`) фиксируют
  инварианты по областям: `forward-only` (всегда активен, включает чистоту без хвостов),
  `fsd-architecture`, `shared-ui`, `tests-pipeline` (включая граничные режимы рантайма и чистоту
  консоли), `env-local`, `comments`.
- **Скиллы** (`.claude/skills/<name>/SKILL.md`, симлинки `.agents/skills/<name>`) ведут рабочие
  процедуры:
  - `/smartdev` — сводка состояния репозитория и выбор одного следующего шага;
  - `/plan` — планирование содержательных задач в `.claude/plans/<slug>.md` и ведение `backlog.md`;
  - `/stack-deep-dive` — проектирование артефактов `docs/stack/*.md` до `status: stable`
    (с рабочей памятью в `state/`, коммитящейся в git);
  - `/scaffold` — генерация FSD-слайса по `stable`-записи карты `../strategy`;
  - `/triage-failure` — раскрутка сбоев и багов до первопричины сквозь слои по петле `RED → GREEN`;
  - `/infra-handoff` — оформление блока `=== INFRA HANDOFF ===` при смене runtime env, CSP или edge;
  - `/release` — выпуск и приёмка Docker-образа в реестр с печатью handoff-блока для `<org>/infra`;
  - `/upgrade` — обновление обвязки из шаблона `spa-frontend-template` через `pnpm template:update`.
- **Память** — внешняя авто-память отключена (`autoMemoryEnabled: false`): знания, которые должны
  пережить сессию, фиксируются только в репозитории (`CLAUDE.md`, `.claude/rules/`, `state/`
  скиллов, `docs/`).

## Версия обвязки

Развёрнутые форки получают обновления обвязки из канонического шаблона трёхсторонним слиянием git
через `pnpm template:update` (`scripts/template-update.sh`), рабочая процедура — скилл `/upgrade`.

- **`.template/paths`** — явный перечень путей обвязки шаблона: `.template` (кроме `face`),
  `AGENTS.md`, `.claude/{hooks,rules,settings.json}`, `.agents/rules`, 8 постоянных скиллов в
  `.claude/skills/<имя>` и `.agents/skills/<имя>` (без `stack-deep-dive/state` и **без одноразовых
  скиллов онбординга `init-service` и `de-template`**, чтобы в развёрнутых форках не воскрешались
  снятые скиллы и не возникали битые симлинки), `scripts` (кроме `scripts/mutants.txt` форка),
  `.gate-fixtures`, `biome-plugins`, `docker`, конфиги линтеров/сборки/тестов/хуков, `.gitleaks.toml`,
  `SECURITY.md` и стационарные доки (`docs/README.md`, `docs/contributing.md`, `docs/reference`,
  `docs/stack/README.md`, `docs/stack/_templates`). Проектные слайсы `src/`, `e2e/`,
  `scripts/mutants.txt`, `README.md`, `CLAUDE.md`, заполненные `docs/stack/*.md`, `package.json` и
  `pnpm-lock.yaml` по умолчанию не перезаписываются.
- **Код и конфиги форка** (вне `.template/paths`): если шаблон исправил уязвимость или платформенный
  модуль вне обвязочных путей, тег объявляет пути в разделах `Безопасность:` и `Платформа:` с
  подсказкой `PATHS='<пути>'`. Скрипт требует явного решения до переноса (`PATHS='<пути>'` или
  `PATHS=-` с причиной отказа в теле коммита).
- **`.template/version`** — текущая версия обвязки в формате `vX.Y.Z`. Первый перенос форка идёт от
  коммита шаблона, из которого создан форк (по совпадению git-tree первого коммита), последующие —
  от `.template/version`.
- **`.template/face`** — маркеры шаблонного пакета и учебные reference-слайсы (`todos`, `profile` и
  связанные обработчики), которые снимает `/de-template`.
- **Пространство тегов.** В форке `refs/tags/v*` заняты релизами самого кабинета, поэтому
  `pnpm template:update` скачивает теги шаблона из remote `template` (`--no-tags`, `push = no_push`)
  изолированно в `refs/template/v*`.
- **Выпуск новой версии шаблона** (по решению мейнтейнера): обновить `.template/version`, прогнать
  `pnpm check`, создать аннотированный тег `git tag -a --cleanup=verbatim vX.Y.Z -F <файл>` и
  проверить аннотацию командой `pnpm template:update --annotation vX.Y.Z`.

### Формат аннотации тега шаблона

Пустые разделы опускаются; каждый раздел отделяется пустой строкой и начинается заголовком без
отступа и маркеров ровно из списка (`Breaking:`, `Гейт:`, `Безопасность:`, `Платформа:`, `Обвязка:`,
`Эталон:`, `Как обновиться:`):

```text
vX.Y.Z

<краткое вступление прозой — по желанию>

Breaking:
- <что изменилось в контракте обвязки> → <что форк правит руками после переноса>

Гейт:
- <новая или усиленная проверка pnpm check> → <как привести к ней файлы форка>

Безопасность:
- <фикс вне .template/paths: что закрывает и чем грозит пропуск> → PATHS='<пути>'

Платформа:
- <остальные улучшения вне .template/paths: src/shared, src/app, package.json> → PATHS='<пути>'

Обвязка:
- <правила, скиллы, скрипты, конфиги гейтов, docker — приходят автоматически по .template/paths>

Эталон:
- <правки учебных слайсов канона — развёрнутым форкам переносить не нужно>

Как обновиться:
1. <последовательность команд, если требуется больше, чем pnpm template:update TO=vX.Y.Z PATHS=…>
```

Формат проверяется командой `pnpm template:update --annotation vX.Y.Z`: разделы `Безопасность:` и
`Платформа:` разбираются движком автоматически.

## Как менять обвязку

Содержательные изменения правил, скиллов и скриптов гейта ведутся через `/plan`. Новое правило
линтера или проверка скрипта гейта обязательно приходят тем же коммитом с негативной фикстурой в
`.gate-fixtures/` и строкой в `.gate-fixtures/expected.json`, а устаревшие правила и мёртвый код
сразу вычищаются без хвостов.
