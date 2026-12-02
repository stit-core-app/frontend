import type { Messages } from '@lingui/core'

// Дополнение к реестру — до следующего тега реестра. Строк нет в теге app-v0.3.1, они утверждены и войдут в тег
// 0.4.0: с ним каталог даст генератор (scripts/texts.mjs), а этот файл уйдёт.
export const ahead = {
  'app.vhod.too-many-attempts.inline-message': [
    'Слишком много попыток входа. Подождите немного и войдите снова',
  ],
  'app.servis-ne-otvechaet.title.title': ['Сервис кабинета не отвечает'],
  'app.servis-ne-otvechaet.body.body': [
    'Проверьте, что он запущен, или попросите агента запустить его',
  ],
  'app.servis-ne-otvechaet.retry.action': ['Повторить'],
  'karta.holst.write-conflict.inline-message': [
    ['cause', 'select', { files: ['Карту перезагрузили из файлов'], other: ['Карту изменили'] }],
    ', пока вы правили. Правка не пропала — обновите карту и повторите',
  ],
  'karta.holst.write-refresh.action': ['Обновить карту'],
  'karta.holst.write-reference-gone.inline-message': [
    'Пока вы правили, удалили то, на что ссылается правка, — её не записали. Обновите карту',
  ],
  'karta.holst.write-removed.inline-message': [
    'Этот знак удалили, пока вы правили, — правку некуда записать. Обновите карту',
  ],
  'karta.holst.write-rejected.inline-message': [
    'Кабинет не записал правку: ',
    ['reason'],
    '. Она не пропала — исправьте и повторите',
  ],
  'karta.holst.read-only-builtin.inline-message': ['Это карта-пример, её можно только читать'],
  'karta.element.write-conflict.inline-message': [
    ['cause', 'select', { files: ['Карту перезагрузили из файлов'], other: ['Карту изменили'] }],
    ', пока вы правили. Правка не пропала — обновите карту и повторите',
  ],
  'karta.element.write-refresh.action': ['Обновить карту'],
  'karta.element.write-reference-gone.inline-message': [
    'Пока вы правили, удалили то, на что ссылается правка, — её не записали. Обновите карту',
  ],
  'karta.element.write-removed.inline-message': [
    'Этот знак удалили, пока вы правили, — правку некуда записать. Обновите карту',
  ],
  'karta.element.write-rejected.inline-message': [
    'Кабинет не записал правку: ',
    ['reason'],
    '. Она не пропала — исправьте и повторите',
  ],
  'karta.element.read-only-builtin.inline-message': ['Это карта-пример, её можно только читать'],
  'karta.element.write-conflict-panel.inline-message': [
    ['cause', 'select', { files: ['Карту перезагрузили из файлов'], other: ['Карту изменили'] }],
    ', пока вы правили. Введённое не пропало — обновите карту и повторите',
  ],
  'karta.element.write-rejected-panel.inline-message': [
    'Кабинет не записал правку: ',
    ['reason'],
    '. Введённое не пропало — исправьте и повторите',
  ],
  'karta.pravka-karty.link-exists.status': ['Выберите другой узел: такая линия уже есть'],
  'karta.karta-processa.legend-channel-dir.label': ['знак входа или выхода'],
  'karta.karta-processa.legend-channel-dir.tooltip': [
    'Без подробностей у плашки канала входа или выхода — знак направления вместо значка канала. Выбрали точку — плашки горят',
  ],
} satisfies Messages
