import type { Messages } from '@lingui/core'

// Дополнение к реестру — до следующего тега реестра: строки, которых в теге app-v0.4.0 нет или они там другие. Они
// утверждены и войдут в тег 0.4.1: с ним каталог даст генератор (scripts/texts.mjs), а этот файл уйдёт.
export const ahead = {
  'app.shell.leave-unsaved.confirm-title': ['Уйти без правки?'],
  'app.shell.leave-unsaved.confirm-body': [
    'Если уйти сейчас, правка пропадёт: ',
    ['state', 'select', { writing: ['она ещё записывается'], other: ['её не записали'] }],
  ],
  'app.shell.leave-unsaved-stay.action': ['Остаться'],
  'app.shell.leave-unsaved-leave.action': ['Уйти без правки'],
  'karta.holst.undo-failed.toast': [
    [
      'cause',
      'select',
      {
        stale: ['Кабинет не отменил правку: карту успели изменить — повторите'],
        reloaded: ['Кабинет не отменил правку: карту перезагрузили из файлов — повторите'],
        other: ['Кабинет не отменил правку — повторите'],
      },
    ],
  ],
  'karta.holst.undo-failed-retry.action': ['Повторить'],
  'karta.element.undo-failed.toast': [
    [
      'cause',
      'select',
      {
        stale: ['Кабинет не отменил правку: карту успели изменить — повторите'],
        reloaded: ['Кабинет не отменил правку: карту перезагрузили из файлов — повторите'],
        other: ['Кабинет не отменил правку — повторите'],
      },
    ],
  ],
  'karta.element.undo-failed-retry.action': ['Повторить'],
  'app.shell.alert-error.label': ['Ошибка'],
  'app.shell.alert-info.label': ['К сведению'],
  'app.shell.field-counter.caption': [['count'], ' из ', ['max']],
  'app.shell.reason-server-error.label': ['сервис ответил ошибкой'],
  'pravki.spisok-pravok.undo-unavailable.toast': [
    'Ответ уже не отменить: отменить можно только последнюю свою правку',
  ],
  'pravki.spisok-pravok.undo-element-changed.toast': [
    'Ответ уже не отменить: после него элементы правки изменили',
  ],
  'karta.holst.reason-layout-failed.label': ['сбой при построении'],
  'fajly.provodnik-karty.size.label': ['Размер'],
  'fajly.provodnik-karty.size.caption': [
    [
      'unit',
      'select',
      { kb: [['size'], ' КБ'], mb: [['size'], ' МБ'], none: ['—'], other: [['size'], ' Б'] },
    ],
  ],
  'fajly.provodnik-karty.file-state.status': [
    [
      'state',
      'select',
      {
        written: [['when']],
        behind: ['Ждёт записи'],
        changed: ['Изменён в обход кабинета'],
        missing: ['Файла нет'],
        outside: ['Кабинет не пишет'],
        unchecked: ['Не сверяется'],
        unreadable: ['Кабинет не показывает'],
        other: ['—'],
      },
    ],
  ],
  'fajly.provodnik-karty.file-unreadable.inline-message': [
    'Этот файл кабинет не показывает: он не текстовый, слишком большой или закрыт для чтения. Сам файл на месте',
  ],
  'fajly.provodnik-karty.written-when.caption': [
    ['day', 'select', { today: ['сегодня, ', ['time']], other: [['date'], ', ', ['time']] }],
  ],
  'fajly.fajly-karty.read-only-folder.inline-message': [
    'Файлы проекта закрыты для записи: правки сохранятся в кабинете и попадут в файлы, когда вы разрешите ему запись',
  ],
  'fajly.fajly-karty.folder-unavailable.inline-message': [
    'Файлов проекта нет на этом устройстве. Верните их на место или подключите проект заново',
  ],
  'karta.holst.read-only-folder.inline-message': [
    'Файлы проекта закрыты для записи: правки сохранятся в кабинете и попадут в файлы, когда вы разрешите ему запись',
  ],
  'karta.holst.folder-unavailable.inline-message': [
    'Файлов проекта нет на этом устройстве: карту можно только смотреть. Чтобы править её, верните файлы на место или подключите проект заново',
  ],
  'karta.karta-processa.slice-pass.caption': [
    'одновременно — передача: «',
    ['from'],
    '» → «',
    ['to'],
    '»',
  ],
  'karta.karta-processa.slice-mark.caption': ['одновременно — веха по итогу «', ['of'], '»'],
  'karta.kommentarii-elementa.error-action.inline-message': [
    'Кабинет не записал комментарий, но текст не пропал — повторите',
  ],
  'karta.kommentarii-elementa.retry.action': ['Повторить'],
  'karta.element.comment-restore-failed.inline-message': [
    'Комментарий уже не вернуть: карту перенесли из файлов',
  ],
  'karta.karta-processa.slice-flow.caption': [
    'тот же столбец — по порядку: «',
    ['from'],
    '» → «',
    ['to'],
    '»',
  ],
  'proekty.karty-proekta.relation-failed.inline-message': [
    'Карта добавлена, но точка «',
    ['point'],
    '» не связана с ней — повторите',
  ],
  'proekty.karty-proekta.relation-retry.action': ['Повторить'],
  'proekty.karty-proekta.relation.error': ['Пара — карта другой модальности'],
  'proekty.karty-proekta.relation-point.caption': ['Точка карты «', ['map'], '»'],
  'proekty.karty-proekta.relation-none.empty': ['Карт и точек с таким названием нет'],
  'pravki.pravki-agenta.element.caption': [
    [
      'kind',
      'select',
      {
        point: ['Точка «', ['name'], '»'],
        barrier: ['Барьер «', ['name'], '»'],
        means: ['Средство «', ['name'], '»'],
        other: [['name']],
      },
    ],
  ],
  'proekty.karty-proekta.modality.caption': [
    ['modality', 'select', { tobe: ['Как будет'], hybrid: ['Гибрид'], other: ['Как есть'] }],
  ],
  'proekty.karty-proekta.no-purpose.caption': ['Цель картирования не записана'],
  'proekty.karty-proekta.read-only.status': ['Только для чтения'],
  'proekty.karty-proekta.read-only.tooltip': ['Карту можно только смотреть: править её нельзя'],
  // Слово — шаблоном: в кавычках noSecrets принимает его за ключ.
  'proekty.karty-proekta.stable.status': [`Устойчивая`],
  'proekty.karty-proekta.stable.tooltip': ['Устойчивую карту только читают и комментируют'],
  'app.shell.map-switch.read-only.status': ['только для чтения'],
  // Слова — шаблонами: в кавычках noSecrets принимает их за ключ.
  'app.shell.map-switch.stable.status': [`устойчивая`],
  'karta.opisanie-karty.version-current.caption': [
    'Текущая — ',
    ['status', 'select', { stable: [`устойчивая`], other: ['черновик'] }],
  ],
  'proekty.proekty-zakazchikov.title.title': ['Проекты'],
  'proekty.vse-proekty.loading.title': ['Проекты'],
  'app.ne-najdeno.to-projects.link': ['К проектам'],
  'proekty.karty-v-proekte.not-found-to-projects.link': ['К проектам'],
  'proekty.karty-v-proekte.read-only-projects.link': ['К проектам'],
  'proekty.proekty-zakazchikov.maps.caption': [
    [
      'count',
      'plural',
      { one: ['#', ' карта'], few: ['#', ' карты'], many: ['#', ' карт'], other: ['#', ' карты'] },
    ],
  ],
  'proekty.proekty-zakazchikov.no-maps.caption': ['Карт пока нет'],
  'proekty.proekty-zakazchikov.last-change.caption': ['Последняя правка: ', ['date']],
  'proekty.proekty-zakazchikov.changes.caption': ['Неразобранные правки: ', ['count']],
  'proekty.proekty-zakazchikov.maps-list.aria': ['Карты проекта «', ['project'], '»'],
  'proekty.proekty-zakazchikov.more-maps.link': ['Все карты: ', ['count']],
  'obuchenie.obuchenie-metodu.figure-points.aria': [
    'Точки записи к врачу по порядку. У пациента — «Дозвон в клинику» и «Подтверждение записи». У администратора — «Подбор врача и слота» и «Внесение записи в расписание». Линии между ними приглушены',
  ],
  'obuchenie.obuchenie-metodu.figure-lines.aria': [
    'Линии на дорожках пациента и администратора. Сплошная ведёт к «Дозвону в клинику», от неё — штриховая «не всегда дозванивается». Линия точками — разговор с администратором. От «Подбора врача и слота» сплошная идёт к ромбу развилки «Слот ещё свободен?» и дальше по «Да». Точки приглушены',
  ],
  'pravki.pravki-agenta.who-agent.caption': ['Агент'],
  'karta.karta-processa.channel-filter.action': ['Каналы'],
  'karta.karta-processa.channel-filter.tooltip': [
    'Узлы с выбранными каналами — ярко, остальные — бледнее. Карта не меняется',
  ],
  'karta.karta-processa.channel-filter.aria': ['Выделить узлы по каналам'],
  'karta.karta-processa.channel-filter-on.aria': [
    'Каналы: выбрано ',
    ['count'],
    ', узлов с ними: ',
    ['shown'],
    ' из ',
    ['total'],
  ],
  'karta.karta-processa.channel-filter.section-title': ['Каналы карты'],
  'karta.karta-processa.channel-filter-reset.action': ['Сбросить'],
  'karta.karta-processa.channel-filter-chosen.aria': ['Выбранные каналы'],
  'karta.karta-processa.channel-filter-empty.hint': [
    'Выберите канал и направление — остальные узлы станут бледнее',
  ],
  'karta.karta-processa.channel-filter-in.label': ['вход'],
  'karta.karta-processa.channel-filter-out.label': ['выход'],
  'karta.karta-processa.channel-filter-any.label': ['любое'],
  'karta.karta-processa.channel-filter-in.tooltip': ['Узлы, куда приходит по этому каналу'],
  'karta.karta-processa.channel-filter-out.tooltip': ['Узлы, откуда уходит по этому каналу'],
  'karta.karta-processa.channel-filter-any.tooltip': [
    'Узлы с этим каналом — на входе, на выходе или среди каналов',
  ],
  'karta.karta-processa.channel-filter-dir-off.tooltip': [
    'На карте нет узлов с этим каналом в этом направлении',
  ],
  'karta.karta-processa.channel-filter-in.aria': [['channel'], ' — на вход'],
  'karta.karta-processa.channel-filter-out.aria': [['channel'], ' — на выход'],
  'karta.karta-processa.channel-filter-any.aria': [['channel'], ' — любое направление'],
  'karta.karta-processa.channel-filter-remove.aria': ['Снять: ', ['choice']],
  'karta.karta-processa.channel-filter-shown.status': [
    'Узлов с этими каналами: ',
    ['shown'],
    ' из ',
    ['total'],
  ],
  'karta.karta-processa.channel-filter-none.status': ['Ни один узел не подходит'],
  'karta.versiya-karty.changes.section-title': ['Правки вне версии: ', ['count']],
  'karta.versiya-karty.checks.section-title': ['Проверка карты'],
  'karta.versiya-karty.checks-passed.body': ['Ошибок нет'],
  'karta.poisk-po-karte.field.placeholder': ['Имя знака или слово из него'],
  'karta.blok-pod-tochkoj.title-event.section-title': ['Блок под событием'],
  'karta.blok-pod-tochkoj.title-trigger.section-title': ['Блок под триггером'],
  'karta.karta-processa.node.aria': [
    [
      'kind',
      'select',
      {
        point: ['Точка «', ['name'], '»'],
        trigger: ['Триггер «', ['name'], '»'],
        event: ['Событие «', ['name'], '»'],
        other: ['«', ['name'], '»'],
      },
    ],
  ],
  'karta.karta-processa.comment-mark.aria': ['Комментарии, ', ['count']],
  'karta.karta-processa.start-hint-point.hint': [
    'Наведите на точку — появится карточка с тем, что под ней',
  ],
  'karta.karta-processa.start-hint-line.hint': [
    'Наведите на линию — подсветятся знаки на её концах',
  ],
  'karta.karta-processa.start-hint-key.hint': ['Ctrl+Q — подробности под всеми точками'],
  'karta.karta-processa.start-hint-close.tooltip': ['Закрыть подсказку'],
  'karta.nakhodki-i-probely.zone-span.caption': ['от «', ['from'], '» до «', ['to'], '»'],
  'karta.pravka-karty.zone-span.caption': ['от «', ['from'], '» до «', ['to'], '»'],
  'karta.pravka-karty.zone-span-change.action': ['Изменить участок'],
  'karta.nakhodki-i-probely.zone-point.caption': [
    'у ',
    ['kind', 'select', { trigger: ['триггера'], event: ['события'], other: ['точки'] }],
    ' «',
    ['point'],
    '»',
  ],
  'karta.element.corridor-title.caption': [
    [
      'open',
      'select',
      {
        true: ['после «', ['from'], '»'],
        other: ['от «', ['from'], '» до «', ['to'], '»'],
      },
    ],
  ],
  'karta.karta-processa.corridor.aria': [
    [
      'open',
      'select',
      {
        true: ['Коридор после «', ['from'], '»'],
        other: ['Коридор от «', ['from'], '» до «', ['to'], '»'],
      },
    ],
  ],
} satisfies Messages
