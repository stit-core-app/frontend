# Экосистема

Краткая карта роли этого репозитория. Полный канон экосистемы, корня проекта и операционного флоу —
`docs/reference/{ecosystem,project-root}.md` в `<org>/infra` (форк `project-infra-template-compose`;
в корне проекта — `../infra/docs/reference/ecosystem.md`).

## Где этот шаблон

`spa-frontend-template` → форк `<org>/frontend`: шаблон **веб-приложения за логином** (поверхность
`web` рода `app`, а также `admin`, `desktop`, `embed`) — личный кабинет, рабочее место, админка,
дашборд. Код строится по артефактам поверхности из `<org>/strategy`, общается с бэкендом по
same-origin `/api` и упаковывается в непривилегированный nginx-образ для реестра.

Индексируемый контент под поисковики и ИИ-ответы (`web` рода `site` или `landing`) закрывает
соседний шаблон `seo-frontend-template`. В одном проекте могут работать оба: сайт на корневом
домене `${DOMAIN}`, кабинет на `app.${DOMAIN}`.

| Задача | Шаблон → форк |
|---|---|
| личный кабинет, рабочее место, админка, дашборд за логином | **этот шаблон** → `<org>/frontend` |
| страницы для поиска в Google и Яндексе, услуги, кейсы, блог, лендинг | `seo-frontend-template` → `<org>/site` |

## Шаблоны и корень проекта

Шаблоны `stit-core/*` форкаются в репозитории организации проекта `<org>/*`. Рабочая папка проекта
`~/git/<org>/` заводится из шаблона корня `harness-template` (`<org>/harness`): в самом корне лежат
карта проекта `CLAUDE.md` (с симлинком `AGENTS.md -> CLAUDE.md`) и общая обвязка сессии (`.claude/`
и `.agents/`), а форки репозиториев клонируются внутрь вложенными папками репо (`../<name>`). Корень
одинаково работает в `Claude Code, Codex, Antigravity`
([`project-root.md`](https://github.com/stit-core/project-infra-template-compose/blob/main/docs/reference/project-root.md)):

```text
~/git/<org>/   ← harness-template (<org>/harness): CLAUDE.md, AGENTS.md, .claude/, .agents/, local/
├─ strategy/   ← business-strategy-template
├─ infra/      ← project-infra-template-compose (хаб)
├─ frontend/   ← spa-frontend-template (этот репо)
├─ backend/    ← go-backend-template
├─ site/       ← seo-frontend-template
├─ <bot>/      ← telegram-bot-template
└─ mobile/     ← mobile-template
```

| Шаблон → форк | Роль |
|---|---|
| `harness-template` → `<org>/harness` | корень проекта: карта `CLAUDE.md` (`AGENTS.md`), запреты сессии и скиллы корня (`/init-root`, `/root-status`, `/plan-fact`) |
| `business-strategy-template` → `<org>/strategy` | design-time источник истины: бизнес, AJTBD, SWOT, Карта гипотез, Карта процесса-опыта, продукты (`vision`/`surface`, у кабинета — `interface`, `screens`, `design` с `ready.yaml` и `fsd/<surface>/`; у сайта — `site/<surface>/`; у бота и мобильного — `telegram-bot-flow`, `mobile`; `services` + `domains`), ИТ-периметр |
| `project-infra-template-compose` → `<org>/infra` | рантайм проекта (Docker Compose на VPS) и **хаб**: программы сквозных задач, выкатка через хаб (`make bump`) и приёмка (`make accept`) |
| `go-backend-template` → `<org>/backend` | Go-сервис: HTTP API за `/api` того же origin, миграции и контракт `openapi.json` на теге релиза |
| `spa-frontend-template` → `<org>/frontend` | **этот репо**: React SPA (кабинет за логином), непривилегированный nginx-образ в реестре |
| `seo-frontend-template` → `<org>/site` | Astro SEO-сайт (индексируемый контент на `${DOMAIN}`) |
| `telegram-bot-template` → `<org>/<bot>` | Telegram-бот (Python, aiogram) |
| `mobile-template` → `<org>/mobile` | KMP-приложение Android и iOS; выпуск — в магазины приложений |

Библиотеки подключаются зависимостью и не форкаются: `golibinfra` (Go-киты для Go-сервисов) и
`pylibinfra` (Python-киты для `telegram-bot-template`). Итого 8 шаблонов и 2 библиотеки (этот
репозиторий библиотеки не потребляет). Живой эталон единого веб-приложения четырёх методов на базе
этого шаблона развивается в организации `stit-core-app` (`harness`, `strategy`, `frontend`,
`backend`, `infra`).

## Операционный флоу и точки входа

1. **Корень проекта — первым.** Папка `~/git/<org>/` заводится из `harness-template`; внутрь
   вложенными папками клонируются репозитории проекта (этот — в `frontend/`), и отсюда ведётся
   работа одной сессией агента (`Claude Code, Codex, Antigravity`).
2. **До кода — проектирование в `<org>/strategy`.** Материалы заказчика и верхние слои (по задаче) →
   продукт (`vision.md`, `surface.md` с родом `app`) и параллельно набросок дизайн-системы → Карта
   реализации историй `interface/<surface>/` → экраны и ключи текстов `screens/<surface>/`
   (`map.md`, `texts.md`), компоненты дизайн-системы и пакет дизайна `design/` +
   `design/<surface>/ready.yaml` → принятый макет → **FSD-карта `fsd/<surface>/` строго после
   принятого макета** (чтобы не переписывать слайсы на каждой правке экранов) → домены, сервисы и
   ИТ-периметр. Осознанный пропуск фиксируется долгом и движение не блокирует.
3. **Реализация — из корня.** Сессия корня (или её фоновый субагент) приходит в `frontend/` с
   задачей или фазой сквозной программы хаба `<org>/infra` (`parent: infra:<slug>`) и работает
   **обвязкой этого репо**: читает `CLAUDE.md` (`AGENTS.md`), подгружает правила `.claude/rules/`
   (`.agents/rules/`), действует скиллами и подтверждает результат гейтом `pnpm check`. Изменения
   макета, экранов и FSD-карты вносятся в `../strategy` её скиллами.
4. **Прямая сессия в `frontend/`** — штатный режим для локальных задач кабинета: действует та же
   обвязка, а требования к окружению, CSP, edge и порядку выкатки с API передаются блоком
   `=== INFRA HANDOFF ===` (`/infra-handoff` по ходу работы и `/release` при выпуске образа).

## Что репо читает и отдаёт

| Источник | Потребитель | Контракт |
|---|---|---|
| `../strategy/docs/projects/<slug>/` (`fsd/<surface>/`, `screens/<surface>/`, `design/`, `design/<surface>/ready.yaml`, `voice*.yaml`) | `frontend/` | **`stable`-записи FSD-карты** `fsd/<surface>/`, карта экранов `screens/<surface>/map.md` (маршруты, доступ, состояние в адресе) и реестр текстов `texts.md`, пакет дизайна (`system.tokens.json`, `ready.yaml`) и голос продукта — вход `/init-service`, `/de-template` и `/scaffold` |
| `../strategy/docs/projects/<slug>/` (`interface/<surface>/`, `services/<svc>/domains/`, глоссарий) | `frontend/` | контекст историй, форм реализации, объектов оперирования и доменных сущностей (для `entities/*` и сидов MSW) |
| `../backend` (`openapi.json` на теге релиза) | `frontend/` | контракт HTTP API по same-origin `/api` (`https://app.<DOMAIN>/api` → `backend`): синхронизируется с тега релиза бэкенда для Zod-схем и mock-обработчиков |
| `docs/stack/*.md` (здесь) | `/de-template`, `/scaffold` | платформенные решения форка (8 артефактов стека) |
| `docs/reference/deployment.md` (здесь) | `infra/` | контракт образа: runtime env (`SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `RELEASE`), порт `8080`, `/healthz`, CSP, профиль без root |
| образ `<registry>/<org>/frontend:vX.Y.Z` + `=== INFRA HANDOFF ===` | `infra/` | публикует `/release` (по умолчанию `git.stit.tech`); выкатка через хаб — `make bump SVC=frontend TAG=vX.Y.Z`, приёмка — `make accept SVC=frontend` в `<org>/infra` |

Путь к соседней рабочей копии `strategy` задают поля `project-slug`, `strategy-path` (по умолчанию
`../strategy`) и `surface` в `docs/stack/service.md`. Чтение `strategy` и `backend` — строго
одностороннее (только на чтение). Одна кабинетная поверхность `strategy` соответствует одному форку
`<org>/frontend` и отдельному сервису в хабе.

Этот репозиторий **останавливается на образе в реестре**: команды чужих репо (`make ship`,
`make bump`, `make accept`, `ssh`) отсюда не запускаются, а ручные хотфиксы мимо Git и `strategy/`
запрещены. В стеке хаба контейнер работает под явным потолком `mem_limit` на VPS со стандартом
памяти `zram` (`zstd`), а после выкатки проверяются приёмка `make accept SVC=frontend` и чистота
логов `make logs SVC=frontend` без тихих `WARN` и `ERROR`.

## Обновление обвязки из шаблона

Форк создаётся через Gitea «Use this template», подключает канонический шаблон как remote `template`
без тегов и сразу закрывает в него push:

```bash
git remote add --no-tags template git@git.stit.tech:stit-core/spa-frontend-template.git
git remote set-url --push template no_push
```

После прохождения `/init-service` → `/stack-deep-dive` → `/de-template` форк становится
самостоятельным проектом, а улучшения правил, скиллов, скриптов и конфигов гейта подтягивает через
`pnpm template:update` (скилл `/upgrade`): трёхсторонним слиянием путей `.template/paths` от версии
`.template/version` до нового тега шаблона в изолированном пространстве `refs/template/v*`.
