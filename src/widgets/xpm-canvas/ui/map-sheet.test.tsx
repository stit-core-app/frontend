import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { lightLine } from '../model/lit-line'
import type { MapSelection } from '../model/selection'
import { event, flow, lane, makeMap, point, stubTextSizes, touch, trigger } from '../testing'
import { MapCanvas } from './map-canvas'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
  nodes: [
    point('1', 'a', { name: 'Запись', channels: ['mail', 'site'] }),
    point('2', 'a', { name: 'Приём' }),
    point('3', 'b', { name: 'Анализы', channels: ['нет'] }),
  ],
  links: [flow('1', '2'), flow('2', '3')],
  channels: [
    { id: 'mail', name: 'Почта', note: 'письмо' },
    { id: 'site', name: 'Сайт' },
  ],
})

// Страница вокруг холста: держит выбор и показывает его текстом.
function Harness({ map }: { map: XpmMap }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <>
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={map}
        selected={selected}
        onSelect={setSelected}
        withDetails
      />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

function setup(map = MAP) {
  const { container } = render(<Harness map={map} />)
  return {
    container,
    user: userEvent.setup(),
    selection: () => screen.getByRole('status', { name: 'выбор' }),
  }
}

const sheet = () => within(screen.getByRole('region', { name: 'Карта' }))
const sign = (name: RegExp) => sheet().getByRole('button', { name })
// Плашки в замере: подписи с подробностями и без них.
const DETAILED = '.xpm-measure .xpm-label:not(.xpm-brief) .xpm-chip'
const BRIEF = '.xpm-measure .xpm-brief .xpm-chip'

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('каналы под именем точки', () => {
  it('чтецу каналы называет описание знака, имя знака прежнее', async () => {
    const { container } = setup()

    expect(sign(/«Запись»$/)).toHaveAccessibleName('Точка «Запись»')
    expect(sign(/«Запись»$/)).toHaveAttribute('aria-description', 'Каналы: Почта, Сайт')
    expect(sign(/«Анализы»$/)).toHaveAttribute('aria-description', 'Каналы: нет')
    expect(sign(/«Приём»$/)).not.toHaveAttribute('aria-description')
    await expectNoA11yViolations(container)
  })

  it('плашки — на листе и в замере обоих видов: раскладка знает их место', () => {
    setup()

    expect(sheet().getAllByText('Почта', { selector: '.xpm-chip' })).toHaveLength(1)
    expect(screen.getAllByText('Почта', { selector: DETAILED })).toHaveLength(1)
    expect(screen.getAllByText('Почта', { selector: BRIEF })).toHaveLength(1)
  })
})

describe('тихие знаки направления', () => {
  // Запись отправляет заявку по почте, приём принимает её по почте: у обеих точек — тихие знаки; у анализов каналов
  // входа и выхода нет.
  const QUIET = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
    nodes: [
      point('1', 'a', {
        name: 'Запись',
        channels: ['mail'],
        out: [{ text: 'заявка', channel: 'mail' }],
      }),
      point('2', 'a', { name: 'Приём', in: [{ text: 'заявка', channel: 'mail' }] }),
      point('3', 'b', { name: 'Анализы', channels: ['site'] }),
    ],
    links: [flow('1', '2'), flow('2', '3')],
    channels: [
      { id: 'mail', name: 'Почта' },
      { id: 'site', name: 'Сайт' },
    ],
  })
  const quiet = () =>
    sheet()
      .queryAllByText(/./, { selector: '.xpm-chip[data-quiet]' })
      .map(({ textContent }) => textContent)

  it('без подробностей — знаки «Вход» и «Выход» у плашек без выбора; выбор горит ярко, с подробностями тихих нет', async () => {
    const { user } = setup(QUIET)
    expect(quiet()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Подробности' }))
    expect(quiet()).toEqual(['Почта', 'Почта'])
    expect(sheet().queryAllByText('Сайт', { selector: '.xpm-chip[data-side]' })).toEqual([])

    await user.click(sign(/«Запись»$/))
    expect(quiet()).toEqual([])
    expect(sheet().getAllByText('Почта', { selector: '.xpm-chip[data-side]' })).toHaveLength(2)
  })

  it('в режиме правки тихих знаков нет и без подробностей', async () => {
    const user = userEvent.setup()
    render(
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={QUIET}
        selected={null}
        onSelect={vi.fn()}
        mode={{ text: 'Выберите второй узел', onCancel: vi.fn() }}
        withDetails
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Подробности' }))
    // Своя плашка записи — обычная, временной у приёма нет.
    expect(sheet().getAllByText('Почта', { selector: '.xpm-chip' })).toHaveLength(1)
    expect(quiet()).toEqual([])
  })
})

describe('выбор знака и клавиши', () => {
  // Две дорожки: 1 → 2 по первой, 3 — на второй под 2, веха С1 над точкой 1.
  const KEYS = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
    nodes: [
      point('1', 'a'),
      point('2', 'a'),
      point('3', 'b'),
      event('С1', 'a', { role: 'веха', attach: '1' }),
    ],
    links: [flow('1', '2'), flow('2', '3')],
  })
  const stops = () =>
    sheet()
      .getAllByRole('button', { name: /^(Точка|Событие|Триггер) «/ })
      .filter((button) => button.tabIndex === 0)
      .map((button) => button.getAttribute('aria-label'))

  it('повторное нажатие на выбранный знак снимает выбор', async () => {
    const { user, selection } = setup(KEYS)

    await user.click(sign(/ 2»$/))
    expect(selection()).toHaveTextContent('node 2')
    await user.click(sign(/ 2»$/))
    expect(selection()).toHaveTextContent('нет')
  })

  it('у знаков одна остановка Tab: первый знак первой дорожки, потом выбранный', async () => {
    const { user } = setup(KEYS)

    expect(stops()).toEqual(['Точка «Точка 1»'])
    await user.click(sign(/ 3»$/))
    expect(stops()).toEqual(['Точка «Точка 3»'])
  })

  it('стрелки ведут фокус по знакам, Home и End — к краям дорожки; Enter выбирает и снимает выбор', async () => {
    const { user, selection } = setup(KEYS)
    sign(/ 1»$/).focus()

    await user.keyboard('{ArrowRight}')
    expect(sign(/ 2»$/)).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(sign(/ 3»$/)).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(sign(/ 3»$/)).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(sign(/ 2»$/)).toHaveFocus()
    await user.keyboard('{Home}')
    expect(sign(/ 1»$/)).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(sign(/ 1»$/)).toHaveFocus()
    await user.keyboard('{End}')
    expect(sign(/ 2»$/)).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(sign(/ С1»$/)).toHaveFocus()
    expect(stops()).toEqual(['Событие «Точка С1»'])

    await user.keyboard('{Enter}')
    expect(selection()).toHaveTextContent('node С1')
    await user.keyboard('{Enter}')
    expect(selection()).toHaveTextContent('нет')
  })

  it('Shift со стрелкой фокус не трогает: им двигается карта', async () => {
    const { user } = setup(KEYS)
    sign(/ 1»$/).focus()

    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(sign(/ 1»$/)).toHaveFocus()
  })
})

describe('выбор линии', () => {
  // 1 → 2 — короткая, 1 → 3 идёт дальше, на другую дорожку; у линии 2 → 3 подпись.
  const LINES = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
    nodes: [point('1', 'a'), point('2', 'a'), point('3', 'b')],
    links: [
      flow('1', '2'),
      flow('1', '3'),
      touch('2', '3', { label: 'звонок', delay: { time: 'сутки' } }),
    ],
  })

  it('подпись линии выбирает линию, и окно карты этот выбор не снимает; задержка не нажимается', async () => {
    const { user, selection } = setup(LINES)

    await user.click(sheet().getByText('звонок'))
    expect(selection()).toHaveTextContent('link 2>3')
    await user.click(sheet().getByText('сутки'))
    expect(selection()).toHaveTextContent('нет')
  })

  it('полосы нажатия — у каждой линии, длинная лежит под короткой', () => {
    const { container } = setup(LINES)
    const { innerHTML: html } = container
    const at = (id: string) => html.search(new RegExp(`data-line="${id.replace('>', '(>|&gt;)')}"`))

    expect(at('1>3')).toBeGreaterThan(-1)
    expect(at('1>3')).toBeLessThan(at('1>2'))
  })
})

describe('пути при наведении', () => {
  // 1 → 2 → 3 по одной дорожке, у линии 2 → 3 подпись.
  const PATHS = makeMap({
    lanes: [lane('a', { name: 'Пациент' })],
    nodes: [point('1', 'a'), point('2', 'a'), point('3', 'a')],
    links: [flow('1', '2'), flow('2', '3', { label: 'потом' })],
  })
  // Контуры и рамки рисует разметка без ролей: смотрим её.
  const marks = (container: HTMLElement) => {
    const { innerHTML: html } = container
    return {
      hover: html.split('xpm-path xpm-path-hover').length - 1,
      selected: html.split('xpm-path xpm-path-selected').length - 1,
      ends: [...html.matchAll(/data-node="([^"]+)"[^>]*data-put=""/g)].map(([, id]) => id),
    }
  }

  it('знак под указателем: контуры всех его линий, у других концов рамок нет; ушёл — контуров нет', async () => {
    const { user, container } = setup(PATHS)

    await user.hover(sign(/ 2»$/))
    expect(marks(container)).toEqual({ hover: 2, selected: 0, ends: ['2'] })
    await user.unhover(sign(/ 2»$/))
    expect(marks(container)).toEqual({ hover: 0, selected: 0, ends: [] })
  })

  it('подпись линии под указателем: контур линии и рамки обоих её концов', async () => {
    const { user, container } = setup(PATHS)

    await user.hover(sheet().getByText('потом'))
    expect(marks(container)).toEqual({ hover: 1, selected: 0, ends: ['2', '3'] })
  })

  it('линию подсвечивает и строка панели: контур линии и рамки её концов; погасла — контуров нет', () => {
    const { container } = setup(PATHS)

    act(() => lightLine('2>3'))
    expect(marks(container)).toEqual({ hover: 1, selected: 0, ends: ['2', '3'] })
    act(() => lightLine(null))
    expect(marks(container)).toEqual({ hover: 0, selected: 0, ends: [] })
  })

  it('выбор сильнее наведения: у выбранной линии контур выбора, а не наведения', async () => {
    const { user, container } = setup(PATHS)

    await user.click(sheet().getByText('потом'))
    expect(marks(container)).toMatchObject({ hover: 0, selected: 1 })
    await user.hover(sign(/ 3»$/))
    expect(marks(container)).toMatchObject({ hover: 0, selected: 1 })
  })

  it('касание пути не подсвечивает', () => {
    const { container } = setup(PATHS)

    fireEvent.pointerEnter(sign(/ 2»$/), { pointerType: 'touch' })
    expect(marks(container).hover).toBe(0)
  })

  it('фокус с клавиатуры подсвечивает пути знака, как наведение', async () => {
    const { user, container } = setup(PATHS)

    await user.tab()
    expect(sign(/ 1»$/)).toHaveFocus()
    expect(marks(container)).toEqual({ hover: 1, selected: 0, ends: ['1'] })
  })
})

describe('подсветка каналов при выборе точки', () => {
  // 1 → 2: выход 1 и вход 2 — по почте; у 1 почта не своя.
  const LIT = makeMap({
    lanes: [lane('a', { name: 'Пациент' })],
    nodes: [
      point('1', 'a', { out: [{ text: 'письмо', channel: 'mail' }] }),
      point('2', 'a', { channels: ['mail'], in: [{ text: 'письмо', channel: 'mail' }] }),
    ],
    links: [flow('1', '2')],
    channels: [{ id: 'mail', name: 'Почта' }],
  })
  const lit = () => sheet().queryAllByText('Почта', { selector: '.xpm-chip[data-side]' })

  it('выбор точки зажигает её вход и выход и передачу у соседа; описание знака называет их; снятие гасит', async () => {
    const { user } = setup(LIT)
    expect(sign(/ 1»$/)).not.toHaveAttribute('aria-description')

    await user.click(sign(/ 2»$/))
    expect(lit()).toHaveLength(2)
    expect(sign(/ 2»$/)).toHaveAttribute(
      'aria-description',
      'Каналы: Почта. Вход по каналам: Почта',
    )
    expect(sign(/ 1»$/)).toHaveAttribute('aria-description', 'Выход по каналам: Почта')

    await user.click(sign(/ 2»$/))
    expect(lit()).toHaveLength(0)
  })

  it('наведение каналы не зажигает; место под временную плашку держит замер', async () => {
    const { user } = setup(LIT)

    await user.hover(sign(/ 2»$/))
    expect(lit()).toHaveLength(0)
    expect(screen.getAllByText('Почта', { selector: DETAILED })).toHaveLength(2)
    expect(screen.getAllByText('Почта', { selector: BRIEF })).toHaveLength(2)
  })
})

describe('подсказки обозначений', () => {
  // 1 → 2 по дорожке, 2 → 3 — в другую, с подписью; у точки 1 — вход и средство, точка 2 — опциональная.
  const TIPS = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Сеть клиник' })],
    nodes: [
      point('1', 'a', { in: ['направление'], means: [{ text: 'МИС', status: 'есть' }] }),
      point('2', 'a', { optional: true }),
      point('3', 'b'),
    ],
    links: [flow('1', '2'), flow('2', '3', { label: 'да' })],
  })
  // Подсказка полосы нажатия линии (head — «<path») и её подписи (head — класс подписи) — по разметке: запроса по
  // атрибуту у Testing Library нет.
  const tipIn = (container: HTMLElement, head: string, id: string) =>
    new RegExp(`${head} data-line="${id.replace('>', '(?:>|&gt;)')}" data-tip="([^"]*)"`).exec(
      container.innerHTML,
    )?.[1]
  const HIT = '<path'
  const LABEL = 'class="xpm-text"'

  it('знак, линия, подпись, заголовок раздела и пометка средства говорят, что значат', () => {
    const { container } = setup(TIPS)

    expect(sign(/«Точка 1»$/)).toHaveAttribute(
      'data-tip',
      'Ключевая точка — участник решает, что-то меняется или участники встречаются',
    )
    expect(sign(/«Точка 2»$/)).toHaveAttribute(
      'data-tip',
      'Опциональная точка — бывает не всегда, «шляпка» её обходит. Когда бывает — под точкой',
    )
    expect(tipIn(container, HIT, '1>2')).toBe(
      'Сплошная линия тока — переход обеспечен, ничто не держит поток',
    )
    expect(container.innerHTML).toMatch(
      /<path data-line="1(?:>|&gt;)2" data-tip="[^"]*" data-tip-at="pointer"/,
    )
    expect(tipIn(container, LABEL, '2>3')).toBe(
      'Передача хода без встречи — участник закончил свою часть, следующий продолжает у себя',
    )
    expect(sheet().getByText('Вход')).toHaveAttribute(
      'data-tip',
      'Вход — данные и вещи, которые есть до точки',
    )
    expect(sheet().getByText('есть')).toHaveAttribute('data-tip', 'Есть — уже работает')
  })

  it('у выбранных знака и линии подсказки нет: о них говорит панель', async () => {
    const { container, user } = setup(TIPS)

    await user.click(sign(/«Точка 1»$/))
    expect(sign(/«Точка 1»$/)).not.toHaveAttribute('data-tip')
    await user.click(sheet().getByText('да'))
    expect(sign(/«Точка 1»$/)).toHaveAttribute('data-tip')
    expect(tipIn(container, HIT, '2>3')).toBeUndefined()
    expect(tipIn(container, LABEL, '2>3')).toBeUndefined()
    expect(tipIn(container, HIT, '1>2')).toBeDefined()
  })
})

it('кнопка знака несёт адрес своего элемента: вид узла, адрес карты и номер', () => {
  setup(
    makeMap({
      nodes: [point('1'), event('С2', 'b'), trigger('Т1')],
      links: [flow('1', 'Т1'), flow('С2', 'Т1')],
    }),
  )
  const refs = screen.getAllByRole('button').map((button) => button.getAttribute('data-ref'))

  expect(refs).toEqual(
    expect.arrayContaining(['xpm:point:zapis/1', 'xpm:event:zapis/С2', 'xpm:trigger:zapis/Т1']),
  )
})
