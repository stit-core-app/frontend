# Prune reference-слайсов

Учебные слайсы шаблона — это **живой образец**, не «технический долг».
Удаляются **после** того как собственные слайсы (из FSD-карты strategy
через `/scaffold`, Phase B) уже сгенерированы и работают.

## Что удалить (8 точек)

1. `src/features/auth/` — Login-форма
2. `src/features/create-todo/`
3. `src/features/theme/` — оставить, если планируется i18n+тема (часто полезно)
4. `src/entities/session/`
5. `src/entities/user/`
6. `src/entities/todo/`
7. `src/pages/login.tsx`, `src/pages/profile.tsx`, `src/pages/todos.tsx`
8. `src/widgets/app-shell/` — **проверь**, что свой AppShell готов, иначе
   оставь как baseline и допиши под себя

## Что заменить (не удалять)

- `src/pages/index.tsx` — переписать под главную проекта (PageHeader + контент
  из своих widget/feature)
- `src/pages/__root.tsx` — оставить, но AppShell может быть свой

## Mock-handlers

В `src/shared/api/mock/handlers/`:

- `auth.ts`, `todos.ts`, `users.ts` — удалить (если auth не оставляем)
- `error.ts` — оставить (универсальный сценарий)
- Заменить на свои handlers по `shared-api.md § Сценарии данных` FSD-карты
  strategy (`fsd/<surface>/shared-api.md`)

`src/shared/api/mock/db.ts` — пересоздать factory под свои сущности
(см. `entities.md` FSD-карты strategy).

`src/shared/api/mock/persist.ts` — снапшот (`Snapshot`, `loadSnapshot`,
`saveSnapshot`) перечисляет модели `db` поимённо: переписать под свои.

`src/shared/api/mock/seeds/factories.ts` — заменить `makeUser`/`makeTodo` на
свои `make<Entity>`.

`src/shared/api/mock/scenarios/index.ts` — переписать `seedPopulated` /
`seedAuthenticated` под свои сущности.

## Тесты эталона

- Тесты удалённых слайсов уходят вместе с ними.
- `src/app/router/routes.test.tsx` и `src/app/root.test.tsx` проверяют страницы и шапку эталона —
  переписать под свои маршруты тем же проходом.
- `src/shared/api/mock/handlers.test.ts`, `index.test.ts`, `persist.test.ts` проверяют ручки, сценарии
  и снимок базы эталона — переписать вместе с mock-слоем.
- `e2e/smoke.spec.ts` проходит страницы и данные эталона — переписать под свои маршруты тем же проходом;
  сервер дыма `e2e/fixtures.ts` берёт обработчики и сценарии mock-слоя — переписать вместе с ними.
- Остаются как есть: тесты `shared/api/client`, `shared/config`, `shared/i18n`, `shared/lib`,
  `shared/observability`, `shared/ui`, `app/init`, `app/providers` и сам набор `@/shared/lib/testing`.
- Блоки мутаций `scripts/mutants.txt` идут за своим кодом: блоки удалённых файлов снимаются, переписанных —
  переписываются под новый код, блоки модулей из списка выше остаются; якоря сверяет `pnpm mutate:check`.

Какой тест положен каждому виду своего кода — таблица rule `tests-pipeline`; свой код приходит со своими
блоками мутаций (там же, § Мутации). Пороги покрытия в `vitest.config.ts` после prune пересчитываются к факту
своего кода (там же, § Покрытие).

## После prune

```bash
pnpm steiger         # должно быть зелёным — нет insignificant-slice
pnpm typecheck       # нет битых импортов
pnpm test            # тесты собственных слайсов проходят
pnpm mutate:check    # якоря блоков мутаций — на месте
pnpm mutate          # блоки мутаций убиты
pnpm build           # бандл собирается
pnpm test:e2e        # дым проходит свои страницы
```
