import { isInaccessible, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { need } from '../lib/access'
import { buildModel, nodeOf } from '../lib/model'
import { event, flow, lane, makeMap, point, touch, trigger } from '../testing'
import {
  ChannelText,
  DelayText,
  hasAnswers,
  JointMark,
  LineText,
  NodeLabel,
  Question,
  ZoneText,
} from './texts'

const model = (parts: Record<string, unknown>) => buildModel(makeMap(parts))

function draw(ui: ReactNode) {
  const { container } = render(ui)
  const { innerHTML: html, textContent: text } = container
  return { html, text }
}

// Подпись первого узла карты.
function label(node: Record<string, unknown>, strip: number | null = null) {
  const built = model({
    nodes: [node],
    channels: [
      { id: 'mail', name: 'Почта', note: 'Письмо с результатом' },
      { id: 'tg', name: 'Чат в Telegram' },
      { id: 'lab', name: 'Лабораторная-информационная система' },
    ],
  })
  const id = need(built.ids[0])
  return render(
    <NodeLabel
      node={nodeOf(built, id)}
      channels={built.channels}
      channelInfo={built.channelInfo}
      strip={strip}
    />,
  )
}

describe('подпись узла', () => {
  it('имя, уточнение и источник сигнала; пустого блока нет', () => {
    const { container } = label(
      event('С1', 'a', { name: 'Звонок', note: 'С 8 до 20', source: 'АТС', code: '200' }),
    )

    expect(container.textContent).toBe('ЗвонокС 8 до 20АТС, код 200')
    expect(screen.getByText('С 8 до 20')).toHaveStyle({ maxWidth: '256px' })
    expect(container.innerHTML).not.toContain('xpm-block')
  })

  it('у события в ряду вех имя — одной строкой, тексты под ним — своей ширины', () => {
    label(event('С1', 'a', { name: 'Звонок', note: 'С 8 до 20' }), 448)

    expect(screen.getByText('Звонок')).toHaveClass('xpm-name-line')
    expect(screen.getByText('С 8 до 20')).toHaveStyle({ maxWidth: '448px' })
  })

  it('каналы — плашками сразу под именем, до уточнения: слово, значок и подсказка с пояснением', () => {
    const { container } = label(
      point('1', 'a', { name: 'Запись', note: 'днём', channels: ['mail', 'tg', 'lab', 'нет'] }),
    )
    const words = ['Почта', 'Telegram', 'Лабораторная-ин…', 'нет']
    const chips = words.map((word) => screen.getByText(word, { selector: '.xpm-chip' }))

    expect(container.textContent).toBe(`Запись${words.join('')}днём`)
    expect(chips.map((chip) => chip.getAttribute('data-tip'))).toEqual([
      'Канал: Почта — Письмо с результатом',
      'Канал: Чат в Telegram',
      'Канал: Лабораторная-информационная система',
      'Канал: нет',
    ])
    expect(chips.every(isInaccessible)).toBe(true)
    expect(chips[0]).toContainHTML('d="M3 7a2 2 0 0 1 2 -2h14')
  })

  it('без каналов строки плашек нет', () => {
    const { container } = label(point('1', 'a', { name: 'Запись' }))

    expect(container.innerHTML).not.toContain('xpm-chip')
  })

  it('у узла дорожки имя переносится по строкам', () => {
    label(point('1', 'a', { name: 'Запись' }))

    expect(screen.getByText('Запись')).not.toHaveClass('xpm-name-line')
  })

  it('разделы блока: канал и вещь у пункта, пометка средства', () => {
    label(
      point('1', 'a', {
        in: [{ text: 'Талон', nature: 'вещь', channel: 'mail' }, 'Паспорт'],
        means: [
          { text: 'Запись', status: 'есть' },
          { text: 'Чат', status: 'строим' },
        ],
      }),
    )

    expect(screen.getByText('Вход')).toHaveClass('xpm-section-title')
    expect(screen.getByText('Талон')).toHaveTextContent('Почта Талонвещь')
    expect(screen.getByText('Паспорт')).toHaveTextContent(/^Паспорт$/)
    expect(screen.getByText('есть')).toHaveAttribute('data-status', 'есть')
    expect(screen.getByText('строим')).toHaveAttribute('data-status', 'строим')
  })

  it('канал пункта во «Входе» и «Выходе» — плашкой со знаком, в «Действиях» каналы в тексте — плашками, в прочих — словом', () => {
    label(
      point('1', 'a', {
        channels: ['tg'],
        in: [{ text: 'Талон', channel: 'mail' }],
        out: [{ text: 'Результат', channel: 'почта' }],
        actions: ['Ответить в Telegram и прислать по почте', 'Позвонить'],
        means: [{ text: 'Бот', status: 'есть', channel: 'tg' }],
      }),
    )

    expect(screen.getByText('Талон')).toHaveTextContent(/^Почта Талон$/)
    expect(screen.getByText('Результат')).toHaveTextContent(/^Почта Результат$/)
    const [entry, exit] = screen.getAllByText('Почта')
    expect(entry).toHaveAttribute('data-side', 'in')
    expect(entry).toHaveAttribute('data-tip', 'Вход по каналу: Почта — Письмо с результатом')
    expect(exit).toHaveAttribute('data-side', 'out')
    expect(exit).toHaveAttribute('data-tip', 'Выход по каналу: Почта — Письмо с результатом')

    const action = screen.getByText(/^Ответить в/)
    expect(action).toHaveTextContent('Ответить в Telegram и прислать по почте')
    const telegram = within(action).getByText('Telegram')
    expect(telegram).toHaveClass('xpm-channel-plate')
    expect(telegram).not.toHaveAttribute('data-side')
    expect(telegram).toHaveAttribute('data-tip', 'Канал: Чат в Telegram')
    expect(within(action).getByText('почте')).toHaveAttribute(
      'data-tip',
      'Канал: Почта — Письмо с результатом',
    )
    expect(screen.getByText('Позвонить')).toHaveTextContent(/^Позвонить$/)

    expect(screen.getByText('Бот')).toHaveTextContent(/^Чат в Telegram: Ботесть$/)
  })

  it('пункты «Действий» — нумерованным списком по порядку; в остальных разделах списка нет', () => {
    label(
      point('1', 'a', {
        in: ['Паспорт'],
        actions: ['Найти врача', 'Выбрать время'],
        means: [{ text: 'Сайт', status: 'есть' }],
        out: ['Талон'],
      }),
    )

    const lists = screen.getAllByRole('list')
    expect(lists).toHaveLength(1)
    const steps = need(lists[0])
    // нумерованный: чтец называет номер пункта
    expect(steps.tagName).toBe('OL')
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent),
    ).toEqual(['Найти врача', 'Выбрать время'])
    expect(screen.getByText('Действия')).toHaveClass('xpm-section-title')
  })

  it('барьер — с основанием и средствами снятия; одинаковые пункты видны все', () => {
    label(
      point('1', 'a', {
        barriers: [
          { text: 'Долго ждать', basis: 'гипотеза', remedies: ['Запись', 'Запись'] },
          { text: 'Далеко' },
        ],
      }),
    )

    expect(screen.getByText('Долго ждать')).toHaveClass('xpm-barrier')
    expect(screen.getByText('Долго ждать')).toHaveTextContent('Долго ждать(гипотеза)ЗаписьЗапись')
    expect(screen.getByText('Далеко')).toHaveTextContent(/^Далеко$/)
  })

  it('таблица решений точки — с заголовками и вердиктом', () => {
    const rows = [
      { cells: ['Да'], verdict: 'Записать' },
      { cells: ['Нет'], verdict: 'Отказать' },
    ]
    label(point('1', 'a', { table: { columns: ['Есть время'], rows } }))
    const table = screen.getByRole('table')
    const texts = (role: string) =>
      within(table)
        .getAllByRole(role)
        .map(({ textContent }) => textContent)

    expect(texts('columnheader')).toEqual(['Есть время', 'Вердикт'])
    expect(texts('row')).toEqual(['Есть времяВердикт', 'ДаЗаписать', 'НетОтказать'])
    expect(table).toHaveClass('xpm-table')
    expect(table).toHaveStyle({ gridTemplateColumns: 'repeat(2, minmax(min-content, auto))' })
  })
})

describe('имя узла без номера', () => {
  const built = model({
    nodes: [
      point('16', 'a', { name: 'Получение результата', channels: ['mail'], in: ['Письмо'] }),
      event('С1', 'a', { name: 'Появились симптомы' }),
      trigger('Т1', 'a', { name: 'Запишусь на сайте' }),
    ],
    channels: [{ id: 'mail', name: 'Почта' }],
  })
  // Каналы, которые горят при выборе точки: другого следа выбора у подписи нет.
  const chosen = { in: new Set(['mail']), out: new Set<string>() }
  const names = { '16': 'Получение результата', С1: 'Появились симптомы', Т1: 'Запишусь на сайте' }

  it('в подробностях и у выбранной точки — имя, без номера точки и кода события и триггера', () => {
    for (const [id, name] of Object.entries(names)) {
      const view = render(
        <NodeLabel
          node={nodeOf(built, id)}
          channels={built.channels}
          channelInfo={built.channelInfo}
          strip={null}
          marks={chosen}
        />,
      )
      expect(screen.getByText(name)).toHaveTextContent(new RegExp(`^${name}$`))
      view.unmount()
    }
  })

  it('без подробностей — тоже имя, а блок уходит', () => {
    const { container } = render(
      <NodeLabel
        node={nodeOf(built, '16')}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
        marks={chosen}
        brief
      />,
    )
    expect(screen.getByText('Получение результата')).toHaveTextContent(/^Получение результата$/)
    expect(container.innerHTML).not.toContain('xpm-block')
  })
})

describe('подпись без подробностей', () => {
  function brief(node: Record<string, unknown>, strip: number | null = null) {
    const built = model({ nodes: [node], channels: [{ id: 'mail', name: 'Почта' }] })
    const id = need(built.ids[0])
    return render(
      <NodeLabel
        node={nodeOf(built, id)}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={strip}
        brief
      />,
    )
  }

  it('у точки — имя без номера и плашки каналов; уточнения и блока нет', () => {
    const { container } = brief(
      point('1', 'a', { name: 'Запись', note: 'днём', channels: ['mail'], in: ['Паспорт'] }),
    )

    expect(container.textContent).toBe('ЗаписьПочта')
    expect(container.innerHTML).toContain('class="xpm-label xpm-brief"')
    expect(container.innerHTML).not.toContain('xpm-block')
  })

  it('у события и триггера — тоже имя без кода; у события в ряду вех имя — одной строкой', () => {
    const view = brief(event('С1', 'a', { name: 'Звонок', note: 'С 8 до 20' }), 256)
    expect(view.container.textContent).toBe('Звонок')
    expect(screen.getByText('Звонок')).toHaveClass('xpm-name-line')
    view.unmount()

    expect(brief(trigger('Т1', 'a', { name: 'Есть ли запись?' })).container.textContent).toBe(
      'Есть ли запись?',
    )
  })
})

describe('вопрос триггера', () => {
  const table = { columns: ['Что', 'Кто'], rows: [{ cells: ['Анализы', 'Врач'], to: '1' }] }

  it('таблица решений стоит рядом с именем', () => {
    const { container } = label(trigger('Т1', 'a', { name: 'Что нужно', table }))

    expect(container.textContent).toBe('Что нужноЧтоКтоАнализыВрач')
    expect(container.innerHTML).toContain('xpm-question')
    expect(screen.getByRole('table')).toHaveClass('xpm-answers')
    expect(screen.getByRole('table')).toHaveStyle({ gridTemplateColumns: 'repeat(2, max-content)' })
  })

  it('без таблицы вопроса нет — обычная подпись', () => {
    const built = model({ nodes: [trigger('Т1'), trigger('Т2', 'a', { table }), point('1')] })
    render(<Question node={nodeOf(built, 'Т1')} />)

    expect(built.ids.filter((id) => hasAnswers(nodeOf(built, id)))).toEqual(['Т2'])
    expect(screen.getByRole('table')).toHaveStyle({ gridTemplateColumns: 'repeat(1, max-content)' })
  })
})

describe('участники совместной точки', () => {
  // Значок человека рисует круг, значок машины — прямоугольник.
  function mark(node: Record<string, unknown>) {
    const built = model({ lanes: [lane('a', { form: 'машина' })], nodes: [node] })
    const { html, text } = draw(<JointMark node={nodeOf(built, '1')} model={built} />)
    return { text, icons: html.match(/<(?:circle|rect)/g) }
  }

  it('значок и имя у каждого; без указания формы участник — человек', () => {
    const joint = ['Опекун', { name: 'Бот', form: 'машина' }]

    expect(mark(point('1', 'a', { joint }))).toEqual({
      text: '+ Опекун, Бот',
      icons: ['<circle', '<rect'],
    })
  })

  it('имён нет — значок своей дорожки', () => {
    expect(mark(point('1'))).toEqual({ text: '', icons: ['<rect'] })
  })
})

describe('подписи линий и зон', () => {
  const built = model({
    nodes: [trigger('Т1'), point('1'), point('2', 'b')],
    links: [
      flow('Т1', '1', { label: 'да' }),
      touch('Т1', '2', { label: 'спросить', channel: 'mail', delay: { time: 'сутки' } }),
      touch('1', '2', { channel: 'нет', delay: { time: 'час', reason: 'Очередь' } }),
    ],
    channels: [{ id: 'mail', name: 'Почта' }],
  })
  const wire = (index: number) => need(built.wires[index])

  it('ветка триггера — курсивом, остальные линии — обычным текстом', () => {
    render(<LineText wire={wire(0)} model={built} />)
    render(<LineText wire={wire(1)} model={built} />)

    expect(screen.getByText('да')).toHaveClass('xpm-branch')
    expect(screen.getByText('спросить')).toHaveClass('xpm-line-text')
  })

  it('канал — именем, а неизвестный — своим id', () => {
    render(<ChannelText wire={wire(1)} channels={built.channels} />)
    render(<ChannelText wire={wire(2)} channels={built.channels} />)

    expect(screen.getByText('Почта')).toBeInTheDocument()
    expect(screen.getByText('нет')).toBeInTheDocument()
  })

  it('у задержки причина стоит под временем, если она есть; без подробностей — только время', () => {
    expect(draw(<DelayText wire={wire(1)} />).html).toBe(
      '<div class="xpm-delay"><div>сутки</div></div>',
    )
    expect(draw(<DelayText wire={wire(2)} />).text).toBe('часОчередь')
    expect(screen.getByText('Очередь')).toHaveClass('xpm-dim')
    expect(draw(<DelayText wire={wire(2)} brief />).text).toBe('час')
  })

  it('зона названа по виду; заметка — если есть', () => {
    const ends = { from: '1', to: '1' }
    const gray = { id: 'z1', kind: 'серая зона' as const, note: 'Не знаем, кто звонит', ...ends }
    const blank = { id: 'z2', kind: 'белое пятно' as const, ...ends }
    const { html, text } = draw(<ZoneText zone={gray} width={384} />)

    expect(text).toBe('Серая зонаНе знаем, кто звонит')
    expect(html).toContain('max-width: 384px')
    expect(draw(<ZoneText zone={blank} width={256} />).text).toBe('Белое пятно')
    expect(draw(<ZoneText zone={gray} width={256} brief />).text).toBe('Серая зона')
  })
})

describe('подсветка каналов в подписи', () => {
  const built = model({
    nodes: [
      point('1', 'a', {
        name: 'Запись',
        channels: ['mail'],
        out: [{ text: 'заявка', channel: 'tg' }],
      }),
    ],
    channels: [
      { id: 'mail', name: 'Почта', note: 'письмо' },
      { id: 'tg', name: 'Чат в Telegram' },
    ],
  })
  const chip = (word: string) => screen.getByText(word, { selector: '.xpm-chip' })
  // Слова плашек по порядку строки.
  const row = () =>
    screen.getAllByText(/./, { selector: '.xpm-chip' }).map(({ textContent }) => textContent)

  it('горящая плашка — значок входа, выхода или обоих и подсказка по стороне; не свой канал — временная в конце', () => {
    render(
      <NodeLabel
        node={nodeOf(built, '1')}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
        marks={{ in: new Set(['mail']), out: new Set(['mail', 'tg']) }}
      />,
    )

    expect(row()).toEqual(['Почта', 'Telegram'])
    expect(chip('Почта')).toHaveAttribute('data-side', 'both')
    expect(chip('Почта')).not.toHaveAttribute('data-extra')
    expect(chip('Почта')).toHaveAttribute(
      'data-tip',
      'Вход по каналу: Почта — письмо. Выход по каналу: Почта — письмо',
    )
    expect(chip('Почта')).toContainHTML('d="M2 12h6M5 9l3 3l-3 3')
    expect(chip('Telegram')).toHaveAttribute('data-side', 'out')
    expect(chip('Telegram')).toHaveAttribute('data-extra', 'true')
    expect(chip('Telegram')).toHaveAttribute('data-tip', 'Выход по каналу: Чат в Telegram')
    expect(chip('Telegram')).toContainHTML('d="M20 12l-10 0')
  })

  it('горит только вход — значок входа и подсказка входа', () => {
    render(
      <NodeLabel
        node={nodeOf(built, '1')}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
        marks={{ in: new Set(['mail']), out: new Set() }}
      />,
    )

    expect(chip('Почта')).toHaveAttribute('data-side', 'in')
    expect(chip('Почта')).toHaveAttribute('data-tip', 'Вход по каналу: Почта — письмо')
    expect(chip('Почта')).toContainHTML('d="M14 12l-10 0')
  })

  it('тихая плашка — цвета обычной, со знаком «Вход» или «Выход» и подсказкой по стороне; не свой канал — временная', () => {
    render(
      <NodeLabel
        node={nodeOf(built, '1')}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
        marks={{ in: new Set(), out: new Set(['tg']) }}
        quiet
      />,
    )

    expect(row()).toEqual(['Почта', 'Telegram'])
    expect(chip('Почта')).not.toHaveAttribute('data-quiet')
    expect(chip('Telegram')).toHaveAttribute('data-quiet', 'true')
    expect(chip('Telegram')).toHaveAttribute('data-side', 'out')
    expect(chip('Telegram')).toHaveAttribute('data-extra', 'true')
    expect(chip('Telegram')).toHaveAttribute('data-tip', 'Выход по каналу: Чат в Telegram')
    expect(chip('Telegram')).toContainHTML('d="M20 12l-10 0')
  })

  it('без выбора не свой канал выхода плашки не получает, а в замере место под неё есть', () => {
    const node = nodeOf(built, '1')
    const { rerender } = render(
      <NodeLabel
        node={node}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
      />,
    )
    expect(row()).toEqual(['Почта'])

    rerender(
      <NodeLabel
        node={node}
        channels={built.channels}
        channelInfo={built.channelInfo}
        strip={null}
        spare
      />,
    )
    expect(row()).toEqual(['Почта', 'Telegram'])
    expect(chip('Telegram')).not.toHaveAttribute('data-side')
  })
})
