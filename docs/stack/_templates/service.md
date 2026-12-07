---
id: stack.service
kind: service
name: service
status: draft
---

# service

## Идентичность

| поле | значение |
|---|---|
| name | _<service>_ |
| scope | `@<org>/frontend` |
| repository | `git@git.stit.tech:<org>/frontend.git` |
| image registry | `git.stit.tech/<org>/frontend` — путь из `origin`, его берёт `pnpm release` |
| version scheme | _semver / git-sha_ |
| owners | _кто_ |

## Связь с экосистемой

Вложенные папки репо в корне проекта (`~/git/<org>/…`):

- strategy: `git.stit.tech/<org>/strategy` — design-time источник истины; поля резолва ниже
- infra: `git.stit.tech/<org>/infra` — хаб: программы сквозных задач и выкатка через хаб (`make bump SVC=frontend TAG=`)
- backend: `git.stit.tech/<org>/backend` (если есть)
- site: `git.stit.tech/<org>/site` — индексируемый сайт (если есть)

| поле | значение |
|---|---|
| project-slug | _папка продукта в `<strategy-path>/docs/projects/<slug>/`_ |
| strategy-path | `../strategy` _(дефолт; override — свой путь)_ |
| surface | _slug SPA-поверхности из `surface.md` strategy — какую поверхность реализует этот фронт_ |

## Generates

- `package.json` — `name`, `version`
- `README.md` — шапка проекта

## Открытые вопросы

- _что_
