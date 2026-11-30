---
id: stack.styling
kind: styling
name: styling
status: draft
---

# styling

## Источники

- **Токен-слой**: собственный — роли в `src/app/styles/index.css` (Tailwind v4
  `@theme`) поверх значений ДС strategy в `src/app/styles/tokens.css` (файл
  меняется заменой целиком); вендорные UI-киты и их токены не используются.
- **CSS framework**: Tailwind v4 (Oxide engine, `@theme`)
- **Темизация**: тема одна — тёмная, её задаёт `tokens.css`; переключателя нет

## Корневой импорт

`src/app/styles/index.css`:

```css
@import "tailwindcss";
@import "./tokens.css"; /* значения ДС */
@import "./fonts.css"; /* @font-face шрифта ДС */

@theme inline { /* роль → переменная ДС */ }
```

## Темизация — оси

| ось | значения | управляется через |
|---|---|---|
| `data-brand` | _список_ | _когда_ |
| `data-density` | `comfortable` / `compact` | _когда_ |

## Layout-конвенции проекта

- `shared/ui/` — проектные обёртки с layout-семантикой (PageHeader, DataTable)
- Тонкие, опираются только на семантические токены `index.css`
- Запрет: хардкод сырых цветов/размеров в компонентах — заводи семантический
  токен в `index.css`, потом используй утилиту

## Generates

- `src/app/styles/index.css`
- `vite.config.ts#plugins[tailwindcss]`

## Открытые вопросы

- _что_
