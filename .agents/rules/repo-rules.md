---
trigger: always_on
description: "Карта узких правил и скиллов stit-core-app/frontend для агентов, читающих AGENTS.md и .agents/."
---

# Узкие правила `frontend` (`.claude/rules/`)

Перед правкой соответствующей области читай правило из `.claude/rules/`:

| Правило | Когда читать |
|---|---|
| `forward-only.md` | любая правка кода, документации, комментариев или PR |
| `fsd-architecture.md` | код в `src/**/*.ts(x)` — слои FSD v2.1, импорты, public API |
| `shared-ui.md` | UI и стили (`src/**/ui/**`, `src/app/styles/**`, `docs/stack/styling.md`) |
| `tests-pipeline.md` | тесты (`*.test.ts(x)`, `e2e/**`, `scripts/mutate.mjs`, `scripts/mutants.txt`) |
| `comments.md` | комментарии в `src/**`, `scripts/**`, `*.config.ts` (только WHY) |
| `env-local.md` | `.env*`, `src/shared/config/**`, `docker/**`, `vite.config.ts` |

Скиллы репо подключены в `.agents/skills/` (симлинки на `.claude/skills/`).
