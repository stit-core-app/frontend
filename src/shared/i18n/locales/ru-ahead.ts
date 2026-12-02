import type { Messages } from '@lingui/core'

// Дополнение к реестру — до следующего тега реестра. Строк нет в теге app-v0.3.1, они утверждены для следующего:
// с ним каталог даст генератор (scripts/texts.mjs), а этот файл уйдёт.
export const ahead = {
  'app.vhod.too-many-attempts.inline-message': [
    'Слишком много попыток входа. Подождите немного и войдите снова',
  ],
  'app.servis-ne-otvechaet.title.title': ['Сервис кабинета не отвечает'],
  'app.servis-ne-otvechaet.body.body': [
    'Проверьте, что он запущен, или попросите агента запустить его',
  ],
  'app.servis-ne-otvechaet.retry.action': ['Повторить'],
} satisfies Messages
