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
  'karta.karta-processa.sign-point.label': ['ключевая точка'],
  'karta.karta-processa.sign-point-outside.label': ['точка вне контроля'],
  'karta.karta-processa.sign-point-optional.label': ['опциональная точка'],
  'karta.karta-processa.sign-point-joint.label': ['совместная точка'],
  'karta.karta-processa.sign-wip.label': ['точка в разработке'],
  'karta.karta-processa.sign-trigger.label': ['триггер'],
  'karta.karta-processa.sign-trigger-table.label': ['таблица решений'],
  'karta.karta-processa.sign-event.label': ['событие'],
  'karta.karta-processa.sign-edge-start.label': ['начало'],
  'karta.karta-processa.sign-edge-continue.label': ['продолжение'],
  'karta.karta-processa.line-flow-solid.label': ['линия тока'],
  'karta.karta-processa.line-flow-dashed.label': ['переход не обеспечен'],
  'karta.karta-processa.line-handover.label': ['передача хода'],
  'karta.karta-processa.line-back.label': ['возврат'],
  'karta.karta-processa.line-parallel.label': ['параллельные ветки'],
  'karta.karta-processa.line-whisker.label': ['вход вне сценария'],
  'karta.karta-processa.line-interaction-sync.label': ['взаимодействие'],
  'karta.karta-processa.line-interaction-directed.label': ['направленное взаимодействие'],
  'karta.karta-processa.line-interaction-delay.label': ['взаимодействие с задержкой'],
  'karta.karta-processa.area-grey-zone.label': ['серая зона'],
  'karta.karta-processa.area-blank.label': ['белое пятно'],
  'karta.karta-processa.area-corridor.label': ['коридор'],
  'karta.holst.undo-unavailable.toast': ['Правку уже не отменить: после неё карту изменили'],
  'karta.element.undo-unavailable.toast': ['Правку уже не отменить: после неё карту изменили'],
  'karta.holst.write-check-failed.inline-message': [
    'Кабинет не записал правку: проверка карты нашла ошибку. Правка не пропала — исправьте и повторите',
  ],
  'karta.element.write-check-failed.inline-message': [
    'Кабинет не записал правку: проверка карты нашла ошибку. Правка не пропала — исправьте и повторите',
  ],
  'karta.element.write-check-failed-panel.inline-message': [
    'Кабинет не записал правку: проверка карты нашла ошибку. Введённое не пропало — исправьте и повторите',
  ],
} satisfies Messages
