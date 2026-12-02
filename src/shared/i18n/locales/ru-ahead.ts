import type { Messages } from '@lingui/core'

// Дополнение к реестру — до следующего тега реестра. Строк нет в теге app-v0.4.0, они утверждены и войдут в тег
// 0.4.1: с ним каталог даст генератор (scripts/texts.mjs), а этот файл уйдёт.
export const ahead = {
  'app.shell.leave-unsaved.confirm-title': ['Уйти без правки?'],
  'app.shell.leave-unsaved.confirm-body': [
    'Если уйти сейчас, правка пропадёт: ',
    ['state', 'select', { writing: ['она ещё записывается'], other: ['её не записали'] }],
  ],
  'app.shell.leave-unsaved-stay.action': ['Остаться'],
  'app.shell.leave-unsaved-leave.action': ['Уйти без правки'],
  'app.shell.alert-error.label': ['Ошибка'],
  'app.shell.alert-info.label': ['К сведению'],
  'app.shell.reason-server-error.label': ['сервис ответил ошибкой'],
  'karta.holst.reason-layout-failed.label': ['сбой при построении'],
  'proekty.proekty-zakazchikov.builtin-project.label': ['Учебный проект'],
  'proekty.karty-proekta.status.tooltip': [
    [
      'status',
      'select',
      {
        stable: ['Карту только читают и комментируют'],
        readonly: ['Карта-пример, её только читают'],
        other: ['Карта собирает поправки, её уточняют'],
      },
    ],
  ],
} satisfies Messages
