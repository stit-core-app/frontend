import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

const XPM = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор' },
    {
      id: 'r',
      name: 'Регистратура',
      kind: 'агент',
      form: 'машина',
      external: true,
      note: 'МИС клиники',
      rows: [{ id: 'r1', name: 'Стойка' }],
    },
  ],
  channels: [{ id: 'mail', name: 'Почта' }],
  nodes: [
    // Первая в файле, а на холсте — правее точки 1: «Точки» дорожки идут по холсту.
    { id: '0', type: 'point', lane: 'p', name: 'Оплата' },
    {
      id: '1',
      type: 'point',
      lane: 'p',
      name: 'Выбор врача',
      note: 'по отзывам',
      optional: true,
      condition: 'если есть направление',
      in: [{ text: 'направление', channel: 'mail' }],
      barriers: [
        {
          text: 'нет свободных окон',
          basis: 'гипотеза',
          remedies: [{ text: 'лист ожидания', status: 'строим' }],
        },
      ],
      out: [{ text: 'полис', nature: 'вещь' }],
      refs: [{ ref: 'strategy:job:vybrat-vracha', rel: 'воплощает', why: 'та же работа' }],
    },
    {
      id: 'Т1',
      type: 'trigger',
      lane: 'p',
      name: 'Есть полис?',
      table: { columns: ['Ответ'], rows: [{ cells: ['да'], to: '1' }] },
    },
    { id: 'С1', type: 'event', lane: 'r', name: 'Запись создана', role: 'веха', attach: '1' },
    { id: 'С2', type: 'event', lane: 'r', name: 'Напоминание' },
  ],
  links: [
    {
      from: '1',
      to: 'Т1',
      type: 'ток',
      style: 'штриховая',
      label: 'если есть полис',
      channel: 'mail',
    },
    { from: '1', to: '0', type: 'ток' },
    {
      from: 'С1',
      to: '1',
      type: 'взаимодействие',
      channel: 'mail',
      delay: { time: 'до суток' },
    },
  ],
}
const MAP = mapResponse(XPM)

const panel = () => within(screen.getByRole('complementary', { name: 'Элемент карты' }))
// Значение свойства, как его видит человек: выбор — выбранным пунктом, признак — «да», остальное — текстом.
const shownValue = (item: HTMLElement) => {
  const control = within(item).queryByRole('combobox') ?? within(item).queryByRole('switch')
  if (control?.getAttribute('role') === 'switch') {
    return control.getAttribute('aria-checked') === 'true' ? 'да' : 'нет'
  }
  return (control ?? item).textContent
}
const labels = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label'))

const serve = (map: typeof MAP) => {
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  server.use(
    http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () => HttpResponse.json(map)),
  )
}

beforeEach(() => serve(MAP))

const open = async (element: string) => {
  const view = renderApp(`${CLINIC}/elements/${element}`)
  await screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 })
  return view
}

describe('блок под событием и триггером', () => {
  const NODES = mapResponse({
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
    lanes: [{ id: 'r', name: 'Регистратура', kind: 'агент' }],
    channels: [{ id: 'mail', name: 'Почта' }],
    nodes: [
      {
        id: 'С5',
        type: 'event',
        lane: 'r',
        name: 'Результат готов',
        in: [{ text: 'результат в системе', channel: 'mail' }],
        out: ['уведомление'],
      },
      {
        id: 'Т2',
        type: 'trigger',
        lane: 'r',
        name: 'Готов ли?',
        in: ['запрос'],
        table: { columns: ['Ответ'], rows: [{ cells: ['да'] }] },
      },
      { id: 'С6', type: 'event', lane: 'r', name: 'Отзыв' },
    ],
  })
  beforeEach(() => {
    const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
    server.use(
      http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () =>
        HttpResponse.json(NODES),
      ),
    )
  })

  it('событие: блок под событием — вход с каналом и выход', async () => {
    await open('event-С5')
    expect(panel().getByRole('button', { name: 'Блок под событием' })).toBeVisible()
    expect(panel().getByText('результат в системе')).toBeVisible()
    expect(panel().getByText('уведомление')).toBeVisible()
  })

  it('триггер: блок под триггером, а таблица решений — только в своём разделе', async () => {
    await open('trigger-Т2')
    expect(panel().getByRole('button', { name: 'Блок под триггером' })).toBeVisible()
    expect(panel().getByText('запрос')).toBeVisible()
    expect(panel().getAllByText('Таблица решений')).toHaveLength(1)
  })

  it('событие без входа и выхода — без блока', async () => {
    await open('event-С6')
    expect(panel().getByRole('heading', { level: 2, name: 'Отзыв' })).toBeInTheDocument()
    expect(panel().queryByRole('button', { name: /^Блок под/ })).not.toBeInTheDocument()
  })
})

describe('панель элемента', () => {
  it('точка: вид, имя без номера — и на экране, и для чтеца, дорожка; блок под точкой, свойства, связи свёрнуты', async () => {
    // Устойчивую карту только читают: блок под точкой и свойства — текстом.
    serve({ data: { ...MAP.data, status: 'stable' } })
    const { container } = await open('point-1')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))

    expect(panel.getByText('Ключевая точка')).toBeVisible()
    expect(panel.getByRole('heading', { level: 2, name: 'Выбор врача' })).toBeVisible()
    // на экране в шапке — имя без номера, как у знака на карте
    expect(panel.getByRole('heading', { level: 2 })).toHaveTextContent(/^Выбор врача$/)
    expect(panel.getByRole('button', { name: 'Открыть дорожку: Пациент' })).toBeVisible()
    expect(panel.getByRole('region', { name: 'Подробности элемента' })).toBeVisible()

    const head = (name: string | RegExp) =>
      panel.getAllByRole('button', { name }).find((button) => button.hasAttribute('aria-expanded'))
    expect(head('Блок под точкой')).toHaveAttribute('aria-expanded', 'true')
    expect(head('Свойства')).toHaveAttribute('aria-expanded', 'true')
    expect(head('Связи с методами: 1')).toHaveAttribute('aria-expanded', 'false')

    const block = within(panel.getByRole('region', { name: 'Блок под точкой' }))
    expect(block.getAllByRole('heading', { level: 4 }).map((group) => group.textContent)).toEqual([
      'Вход',
      'Барьеры',
      'Выход',
    ])
    expect(block.getByText('направление')).toBeVisible()
    expect(block.getByText('Почта:')).toBeVisible()
    expect(block.getByText('лист ожидания')).toBeVisible()
    expect(block.getByText(', строим')).toBeVisible()
    expect(block.getByText('Основа: гипотеза')).toBeVisible()
    expect(block.getByText('вещь')).toBeVisible()

    const props = within(panel.getByRole('region', { name: 'Свойства' }))
    const terms = props.getAllByRole('term').map((term) => term.textContent)
    const values = props.getAllByRole('definition').map(shownValue)
    expect(Object.fromEntries(terms.map((term, index) => [term, values[index]]))).toEqual({
      Дорожка: 'Пациент',
      Опциональная: 'да',
      'Когда бывает': 'если есть направление',
      Уточнение: 'по отзывам',
    })
    await expectNoA11yViolations(container)
  })

  it('точка в чтении: «Действия» — по порядку с номером, как на карте; у других подразделов номеров нет', async () => {
    const nodes = XPM.nodes.map((node) =>
      node.id === '1'
        ? {
            ...node,
            actions: ['поиск врача', 'просмотр окон', 'ввод телефона'],
            means: [{ text: 'сайт', status: 'есть' }],
          }
        : node,
    )
    serve({ data: { ...mapResponse({ ...XPM, nodes }).data, status: 'stable' } })
    await open('point-1')
    const block = within(panel().getByRole('region', { name: 'Блок под точкой' }))
    // Список подраздела — по его пункту.
    const listOf = (item: string) => {
      const list = block.getAllByRole('list').find((each) => within(each).queryByText(item))
      if (!list) throw new Error(`Нет списка с пунктом «${item}»`)
      return list
    }
    const numbers = (list: HTMLElement) =>
      within(list)
        .queryAllByText(/^\d+\.$/)
        .map((number) => number.textContent?.trim())

    const steps = listOf('поиск врача')
    expect(steps.tagName).toBe('OL')
    expect(numbers(steps)).toEqual(['1.', '2.', '3.'])
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((step) => step.textContent),
    ).toEqual(['1. поиск врача', '2. просмотр окон', '3. ввод телефона'])
    // Цифру чтец не читает: порядок ему даёт нумерованный список.
    expect(within(steps).getByText('1.')).toHaveAttribute('aria-hidden', 'true')
    // Вход, средства и выход — без номеров.
    for (const item of ['направление', 'сайт', 'полис']) {
      expect(listOf(item).tagName).toBe('UL')
      expect(numbers(listOf(item))).toEqual([])
    }
  })

  it('переход «Связи с методами» раскрывает раздел; «Свойства» — тоже', async () => {
    const user = userEvent.setup()
    await open('point-1')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll

    const [jump, section] = panel.getAllByRole('button', { name: 'Связи с методами: 1' })
    expect(section).toHaveAttribute('aria-expanded', 'false')
    await user.click(jump as HTMLElement)
    expect(section).toHaveAttribute('aria-expanded', 'true')
    const links = within(panel.getByRole('region', { name: 'Связи с методами: 1' }))
    expect(links.getByText('strategy:job:vybrat-vracha')).toBeVisible()
    expect(links.getByText('воплощает')).toBeVisible()
    expect(links.getByText('та же работа')).toBeVisible()
    expect(scroll).toHaveBeenCalledOnce()

    await user.click(panel.getByRole('button', { name: 'Свойства' }))
    expect(panel.getByRole('button', { name: 'Свойства' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await user.click(panel.getByRole('button', { name: 'Свойства: 4' }))
    expect(panel.getByRole('button', { name: 'Свойства' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('дорожка точки открывает панель дорожки: вид, форма, внешний участник, ряды', async () => {
    const user = userEvent.setup()
    const { router } = await open('event-С1')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))
    expect(panel.getByText('Событие')).toBeVisible()
    const props = within(panel.getByRole('region', { name: 'Свойства' }))
    // Черновик правят: точка вехи — выбором, его пункт — «имя, номер», как в списке выбора.
    expect(props.getAllByRole('definition').map(shownValue)).toEqual([
      'Веха',
      'Регистратура',
      'Выбор врача, 1',
    ])
    expect(
      panel.getByText('Здесь появятся связи элемента с другими методами и частями стратегии'),
    ).toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: 'Открыть дорожку: Регистратура' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/lane-r`))
    const lane = within(await screen.findByRole('complementary', { name: 'Элемент карты' }))
    expect(lane.getByText('Дорожка')).toBeVisible()
    expect(lane.getByRole('heading', { level: 2, name: 'Регистратура' })).toBeVisible()
    expect(lane.getByText('МИС клиники')).toBeVisible()
    expect(lane.queryByRole('button', { name: /^Открыть дорожку/ })).not.toBeInTheDocument()
    const laneProps = within(lane.getByRole('region', { name: 'Свойства' }))
    expect(laneProps.getAllByRole('definition').map((item) => item.textContent)).toEqual([
      'агент',
      'машина',
      'да',
      'Стойка',
    ])
  })

  it('триггер: таблица решений в свойствах, последний столбец — куда ведёт ветка', async () => {
    await open('trigger-Т1')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))

    expect(panel.getByText('Триггер')).toBeVisible()
    expect(panel.queryByRole('button', { name: 'Блок под точкой' })).not.toBeInTheDocument()
    const table = within(panel.getByRole('table'))
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Ответ',
      'Куда',
    ])
    expect(table.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      'да',
      'Выбор врача',
    ])
  })

  it('линия: концы в имени, свойства линии, связей с методами нет; в обратную сторону её нет', async () => {
    const user = userEvent.setup()
    const { container } = await open('link-1>Т1')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))

    expect(panel.getByText('Линия')).toBeVisible()
    expect(
      panel.getByRole('heading', { level: 2, name: 'Выбор врача → Есть полис?' }),
    ).toBeVisible()
    expect(panel.queryByRole('button', { name: /^Открыть дорожку/ })).not.toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /Связи с методами/ })).not.toBeInTheDocument()
    const props = within(panel.getByRole('region', { name: 'Свойства' }))
    const terms = props.getAllByRole('term').map((term) => term.textContent)
    const values = props.getAllByRole('definition').map(shownValue)
    expect(Object.fromEntries(terms.map((term, index) => [term, values[index]]))).toEqual({
      Откуда: 'Выбор врача',
      Куда: 'Есть полис?',
      'Вид линии': 'ток',
      Штриховая: 'да',
      Канал: 'Почта',
      'Подпись линии': 'если есть полис',
    })
    await expectNoA11yViolations(container)

    // В шапке — знак начала, образец линии и знак конца: знак открывает свою панель.
    expect(panel.getByRole('button', { name: 'Точка «Выбор врача»' })).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Триггер «Есть полис?»' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Есть полис?' })).toBeVisible()
  })

  it('«Линии» точки — «Куда» и «Взаимодействия»: образец открывает линию, знак — свою панель', async () => {
    const user = userEvent.setup()
    const { container } = await open('point-1')
    const region = panel().getByRole('region', { name: 'Линии: 3' })
    const lines = within(region)

    expect(lines.getAllByRole('heading', { level: 4 }).map((group) => group.textContent)).toEqual([
      'Куда',
      'Взаимодействия',
    ])
    expect(labels(region)).toEqual([
      'Свойства линии: Выбор врача → Есть полис?',
      'Триггер «Есть полис?»',
      'Свойства линии: Выбор врача → Оплата',
      'Точка «Оплата»',
      'Свойства линии: Запись создана → Выбор врача',
      'Событие «Запись создана»',
    ])
    expect(lines.getByText('если есть полис')).toBeVisible()
    expect(lines.getAllByText('канал: Почта')).toHaveLength(2)
    expect(lines.getByText('до суток')).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(lines.getByRole('button', { name: 'Событие «Запись создана»' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Запись создана' })).toBeVisible()
    const contact = within(panel().getByRole('region', { name: 'Линии: 1' }))
    expect(contact.getByRole('heading', { level: 4 })).toHaveTextContent('Взаимодействия')
    await user.click(
      contact.getByRole('button', { name: 'Свойства линии: Запись создана → Выбор врача' }),
    )
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Запись создана → Выбор врача' }),
    ).toBeVisible()
  })

  it('«Линии» триггера: ток в него — «Откуда»', async () => {
    await open('trigger-Т1')
    const region = panel().getByRole('region', { name: 'Линии: 1' })
    expect(within(region).getByRole('heading', { level: 4 })).toHaveTextContent('Откуда')
    expect(labels(region)).toEqual([
      'Свойства линии: Выбор врача → Есть полис?',
      'Точка «Выбор врача»',
    ])
  })

  it('линий нет — «Линий нет», без совета «Соединить»: в «Ещё» его нет', async () => {
    await open('event-С2')
    const lines = within(panel().getByRole('region', { name: 'Линии: 0' }))
    expect(lines.getByText('Линий нет')).toBeVisible()
    expect(lines.queryByText(/Соединить/)).not.toBeInTheDocument()
  })

  it('дорожка: «Точки» слева направо, как на холсте, с барьерами; ниже — её взаимодействия', async () => {
    const user = userEvent.setup()
    await open('lane-p')
    const region = panel().getByRole('region', { name: 'Точки: 2' })
    const points = within(region)

    expect(labels(region)).toEqual([
      'Точка «Выбор врача»',
      'Точка «Оплата»',
      'Свойства линии: Запись создана → Выбор врача',
      'Событие «Запись создана»',
    ])
    expect(points.getByText('Барьеры: 1')).toBeInTheDocument()
    expect(points.getByRole('heading', { level: 4 })).toHaveTextContent('Взаимодействия')

    await user.click(points.getByRole('button', { name: 'Точка «Оплата»' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Оплата' })).toBeVisible()
  })

  it('Esc в панели элемента — по шагам: первый прячет панель, второй снимает выбор, адрес — карты', async () => {
    const user = userEvent.setup()
    const { router } = await open('point-1')

    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: /^Показать панель/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-1`)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(
        screen.queryByRole('complementary', { name: 'Элемент карты' }),
      ).not.toBeInTheDocument(),
    )
    expect(router.state.location.pathname).toBe(CLINIC)
  })

  it('по адресу нет элемента — так и сказано', async () => {
    await open('point-404')
    const panel = within(screen.getByRole('complementary', { name: 'Элемент карты' }))

    expect(panel.getByRole('heading', { level: 2, name: 'Элемента нет на карте' })).toBeVisible()
    expect(panel.getByText('Возможно, в адресе опечатка')).toBeVisible()
  })
})

// Контуры наведения на холсте рисует разметка без ролей: смотрим её.
const litOnCanvas = () =>
  screen.getByRole('region', { name: 'Запись к врачу' }).innerHTML.split('xpm-path xpm-path-hover')
    .length - 1

it('кнопка строки «Линий» под указателем и в фокусе подсвечивает свою линию на холсте; переход и уход панели её гасят', async () => {
  const user = userEvent.setup()
  await open('point-1')
  const lines = within(panel().getByRole('region', { name: 'Линии: 3' }))
  const line = lines.getByRole('button', { name: 'Свойства линии: Выбор врача → Оплата' })
  expect(litOnCanvas()).toBe(0)

  await user.hover(line)
  expect(litOnCanvas()).toBe(1)
  await user.unhover(line)
  expect(litOnCanvas()).toBe(0)
  act(() => line.focus())
  expect(litOnCanvas()).toBe(1)
  act(() => line.blur())
  expect(litOnCanvas()).toBe(0)

  const trigger = lines.getByRole('button', { name: 'Триггер «Есть полис?»' })
  await user.hover(trigger)
  expect(litOnCanvas()).toBe(1)
  // Нажатие без ухода указателя и фокуса: подсветку гасит панель, которая открыла другой элемент.
  fireEvent.click(trigger)
  expect(await screen.findByRole('heading', { level: 2, name: 'Есть полис?' })).toBeVisible()
  expect(litOnCanvas()).toBe(0)

  const back = within(panel().getByRole('region', { name: /^Линии: \d+$/ }))
  await user.hover(back.getByRole('button', { name: 'Свойства линии: Выбор врача → Есть полис?' }))
  expect(litOnCanvas()).toBe(1)
  // Спрятанная панель гасит подсветку: строки под указателем больше не видно.
  await user.keyboard('{Escape}')
  expect(screen.getByRole('button', { name: /^Показать панель/ })).toBeInTheDocument()
  expect(litOnCanvas()).toBe(0)
  await user.keyboard('{Escape}')
  await waitFor(() =>
    expect(screen.queryByRole('complementary', { name: 'Элемент карты' })).not.toBeInTheDocument(),
  )
  expect(litOnCanvas()).toBe(0)
})

it('язычок спрятанной панели элемента показывает знак точки, человечка или машину у дорожки и знак линии', async () => {
  const user = userEvent.setup()

  const hiddenTab = async (address: string, title: string) => {
    const view = await open(address)
    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    const tab = screen.getByRole('button', { name: `Показать панель: ${title}` })
    const html = tab.innerHTML
    view.unmount()
    return html
  }

  expect(await hiddenTab('point-1', 'Выбор врача')).toContain('<circle')
  expect(await hiddenTab('lane-p', 'Пациент')).toContain('M9 7a3 3')
  expect(await hiddenTab('lane-r', 'Регистратура')).toContain('M12 15v5')
  expect(await hiddenTab('link-1>0', 'Выбор врача → Оплата')).toContain('M3 12h17')
})
