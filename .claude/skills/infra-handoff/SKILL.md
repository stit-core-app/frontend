---
name: infra-handoff
description: Оформить блок INFRA-HANDOFF для хаба <org>/infra и соседей, когда изменение в SPA затрагивает окружение или контракт — новый/изменённый runtime-ключ env в docker/nginx-entrypoint.sh и src/shared/config, директивы CSP в docker/csp.txt, порт/healthcheck/профиль контейнера в docker/, маршруты edge (/api, /.well-known/) или синхронизацию с ломающим контрактом openapi.json бэкенда. Используй при правке docker/*, src/shared/config/*, docs/reference/deployment.md или по запросу пользователя, что нужно передать в инфру.
---

# Skill: infra-handoff

**Шаг 0** — прочитай инструментом Read `.claude/rules/env-local.md` и
`docs/reference/deployment.md § Контракт образа`: они задают границу между сборкой кабинета и
окружением хаба `<org>/infra`.

Зона ответственности этого репо — **код → проверенный nginx-образ в реестре**. Всё, что требует
действий на стороне `<org>/infra` (переменные `.env` на VPS, `compose/frontend.yml`, `mem_limit`,
маршруты и заголовки Traefik, `HTTP_CORS_ORIGINS` у бэкенда, порядок выкатки через хаб с
`../backend`), оформляется явным блоком `=== INFRA HANDOFF ===` в момент изменения, чтобы не
потеряться к моменту `/release`.

## Когда применять

- Добавлен или изменён runtime-ключ env (`window.__APP_CONFIG__`, `docker/nginx-entrypoint.sh`,
  `docker/Dockerfile`, `src/shared/config/index.ts`).
- Изменена политика CSP (`docker/csp.txt`), например новые внешние домены для `img-src` /
  `connect-src`, либо требования к заголовкам и маршрутам edge (`/api`, `/.well-known/`, лимиты тела).
- Изменены порт, `/healthz`, сигнал остановки, ресурсные требования (`mem_limit`) или
  security-профиль контейнера (`read_only`, `tmpfs`, `cap_drop`).
- Кабинет переведён на новый несовместимый контракт `openapi.json` из `../backend`, требующий
  согласованного порядка `make bump SVC=backend` и `make bump SVC=frontend` в хабе.
- Пользователь спрашивает, какие настройки нужны в `<org>/infra` под текущую задачу.

## Когда НЕ применять

- Чисто клиентские правки UI, маршрутов TanStack Router, локальных Zod-схем, текстов Lingui, тестов и
  build-time переменных `VITE_*` для локального dev/mock-режима (в prod-образ они как env контейнера
  не идут).
- Обычный выпуск нового образа без изменения env и контракта — финальный блок с версией и digest
  напечатает сам `pnpm release vX.Y.Z` (`/release`).

## Шаги

### 1. Сверить полноту контракта сквозь все слои репо

Если добавлен или изменён runtime-ключ, убедись, что он синхронно проведён по всем 5 точкам из
`docs/reference/deployment.md § Runtime config` (а снятый ключ полностью вычищен без хвостов):
1. Zod-схема в `src/shared/config/index.ts`;
2. строка `check <KEY> '<regex>'` и запись в `config.js` в `docker/nginx-entrypoint.sh`;
3. `ENV <KEY>=…` в `docker/Dockerfile`;
4. строка таблицы `Env` в `docs/reference/deployment.md § Контракт образа`;
5. позитивные и негативные кейсы в `scripts/accept-image.sh` (`KEYS`).

Помни: в `window.__APP_CONFIG__` никогда не передаются секреты (только публичные параметры среды
вроде `SENTRY_DSN`).

### 2. Сформировать блок

Используй каноническую форму хаба без номера версии (версию и digest образа добавит `pnpm release`
при выпуске):

```text
=== INFRA HANDOFF · <org>/<svc> ===
WHAT:   <что изменилось: ключ env с форматом и дефолтом / CSP / маршрут edge / порядок выкатки с API>
WHY:    <задача, шаг плана или коммит>
ACTION: <точные шаги в <org>/infra: compose/<svc>.yml, .env.example, .env на VPS, Traefik labels, порядок make bump и проверка make accept / make logs>
WHO:    <org>/infra (и <org>/backend, если задет HTTP_CORS_ORIGINS или порядок выкатки контракта API)
DECIDE: <какое значение должен выбрать оператор среды или «дефолт пустой / N ок?»>
RISK:   <что произойдёт без правки: отказ старта контейнера с кодом 1 / блокировка CSP / окно расхождения API>
===
```

`<org>/<svc>` берётся из `origin` репо (в стандартном проекте — `<org>/frontend`). Никаких реальных
секретов в блоке не пиши — только имена переменных и шаблоны формата.

### 3. Сохранить до релиза и передать адресату

- **В активный план:** запиши суть или блок в раздел `## Handoff` активного плана
  `.claude/plans/<slug>.md` тем же коммитом, что и изменение — `scripts/release.sh` автоматически
  выведет разделы `## Handoff` активных планов (`bash scripts/validate-plan.sh --handoff`) рядом со
  своим релизным handoff-блоком. Если план закрывается до релиза, перенеси недоставленный пункт в
  `.claude/plans/backlog.md` с триггером «перед ближайшим `/release`».
- **В корень проекта / пользователю:** если работа пришла фазой программы из `<org>/infra`
  (`parent: infra:<slug>`), включи блок в итоговый отчёт фазы; при прямом заходе покажи блок
  пользователю для передачи в `<org>/infra`.

### 4. Соблюсти границу репозитория

Не запускай из этого репо `make ship`, `make bump`, `make accept`, `ssh` и не редактируй файлы в
`../infra` или `../backend`, никаких ручных SSH-хотфиксов на сервере мимо Git не предлагай. Твоя
задача — выпустить проверенный контракт и отдать точный `INFRA HANDOFF`.

## Anti-patterns

- ❌ Класть секреты в `window.__APP_CONFIG__` или `import.meta.env.VITE_*` — оба попадают в браузер.
- ❌ Принимать произвольный env в `nginx-entrypoint.sh` без `check` по строгому шаблону формата.
- ❌ Откладывать запись «вспомню на релизе» — без записи в `deployment.md § Контракт образа` и в
  `## Handoff` плана детали теряются после `/clear`.
- ❌ Писать размытое `ACTION: обновить конфиг на сервере` вместо точных ключей и команд хаба.
