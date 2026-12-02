# Getting Started

> [META] Этот файл предназначен **только для потребителя шаблона**.
> `/de-template` удаляет его при первом разворачивании в проект.

## Что это

Шаблон React SPA на TypeScript для stit-проектов. Жёсткий FSD,
TanStack Router/Query, MSW для mock-режима, UI-компоненты пишутся в
проекте на собственном токен-слое. После форка
ты пройдёшь несколько этапов проектирования, и репо развернётся в
самостоятельный проект, не помнящий про шаблон.

Проект живёт в одной папке — корне `~/git/<org>/`: форк клонируется в неё
(`~/git/<org>/frontend`), и задачи приходят сюда из корня. До кода всё, что можно,
проектируется в `<org>/strategy`, в том числе FSD-карта этой поверхности; выкатка
уходит в хаб `<org>/infra`. Место репо среди соседей — `docs/reference/ecosystem.md`.

## Путь

```
0. Use this template на Gitea → клон → pnpm install
1. /smartdev          → сводка состояния
2. /init-service      → оркестратор онбординга:
   ├─ привязка к FSD-карте из ../strategy (проектируется там его /fsd-deep-dive)
   ├─ /stack-deep-dive → проектирование стека (docs/stack/*)
   ├─ гейт: stack stable + stable-записи FSD-карты + state чист
   └─ /de-template    → разворот фундамента, /scaffold для каждого своего
                        слайса, затем prune reference-слайсов
3. pnpm dev → SPA крутится в mock-режиме
4. (когда бэк появится) zod-схемы сущностей по контракту → переключи VITE_API_MODE=real
5. pnpm check → /release → образ в registry → выкатка через <org>/infra (make bump)
```

## Шаг 0: подготовка

В клоне форка (`~/git/<org>/frontend`) — remote шаблона без его тегов, push в него закрыт: иначе
случайный push проекта уйдёт в шаблон, а через его зеркало — на GitHub.

```bash
git remote add --no-tags template git@git.stit.tech:stit-core/spa-frontend-template.git
git remote set-url --push template no_push
```

```bash
# Node 24 (через nvm/asdf)
nvm use

# pnpm 10 через corepack
corepack enable
corepack prepare pnpm@10 --activate

# Зависимости и git-хуки (скрипт prepare — lefthook install)
pnpm install

# Браузер дыма — шаг гейта pnpm check
pnpm exec playwright install chromium
```

## Шаг 1: `/smartdev`

В Claude Code:

```
/smartdev
```

Покажет состояние: ветка, drift, активный план, гейты. На свежем форке
скажет «начни с /init-service».

## Шаг 2: `/init-service`

Скилл сам проводит по этапам:

1. **Привязка к FSD-карте** — карта слайсов проектируется в соседнем
   `<org>/strategy` (слой `docs/projects/<slug>/fsd/<surface>/`, его
   `/fsd-deep-dive`); здесь фиксируются поля `project-slug` / `strategy-path`
   (дефолт `../strategy`) / `surface` в `docs/stack/service.md`. Соседа нет —
   скилл подскажет спроектировать карту там и вернуться.
2. **`/stack-deep-dive`** — добивает `docs/stack/{service,runtime,config,routing,api,styling,observability,dependencies}.md`
   поверх базовых выборов шаблона.
3. После stable (stack + записи FSD-карты) запускает **`/de-template`** —
   переименование пакета, обновление README, runtime config, свои слайсы
   через `/scaffold`, затем удаление reference-слайсов.

## Шаг 3: разработка

```bash
pnpm dev              # mock-режим по умолчанию (VITE_API_MODE=mock)
```

С `VITE_MOCK_DEVTOOLS=1` в `.env.local` (шаблон — `.env.local.example`) в левом
нижнем углу появляется мини-панель переключателя mock-сценариев
(`SCENARIOS` в `shared/api/mock/scenarios`: `populated`, `empty`, `error-load` и другие). Состояние
mock-данных сохраняется в `localStorage` (`app.mock.db.v4`), кнопка **reset** чистит.

Когда появится бэк:

```bash
# .env.local
VITE_API_MODE=real
VITE_API_TARGET=https://api.dev.example.com
```

Контракт API описывается рукописными zod-схемами в
`src/entities/<name>/model/schema.ts` (`/openapi.json` бэка — референс);
ответы парсятся схемой прямо в `queryFn`/`mutationFn`.

## Гейт перед push

```bash
pnpm check   # гейт: состав — CLAUDE.md § Гейт
```

Pre-push гоняет тот же гейт на пушимом коммите в свежей рабочей копии рядом с репо.

## Когда что-то идёт не так

- **`/smartdev`** покажет состояние и подскажет, в какой режим или скилл идти
- **Артефакты не stable** → стек — `/stack-deep-dive` здесь; FSD-карта —
  `/fsd-deep-dive` в `<org>/strategy`
- **Reference-слайсы мешают** — удаляются `/de-template` (см. его `references/prune.md`)
