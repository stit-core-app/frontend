import type { Messages } from '@lingui/core'

// Дополнение к реестру — до следующего тега реестра. Строк нет в теге app-v0.4.0, они утверждены и войдут в тег
// 0.4.1: с ним каталог даст генератор (scripts/texts.mjs), а этот файл уйдёт.
export const ahead = {
  'app.shell.leave-unsaved.title': ['Уйти без правки?'],
  'app.shell.leave-unsaved.body': [
    ['state', 'select', { writing: ['Правка ещё записывается'], other: ['Правку не записали'] }],
    '. Если уйти сейчас, она пропадёт',
  ],
  'app.shell.leave-unsaved-stay.action': ['Остаться'],
  'app.shell.leave-unsaved-leave.action': ['Уйти без правки'],
} satisfies Messages
