import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { z } from 'zod'
import { renderApp } from '@/app/testing'
import { useSaveStatus } from '@/entities/change'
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
const CHANGES = '/api/projects/:id/maps/:map/changes'

// Точка 1 опциональная, у точки 2 есть уточнение, событие — внешний сигнал; ток из 1 в 2.
const CONTENT = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'a', name: 'Пациент', kind: 'актор' },
    { id: 'b', name: 'Клиника', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Выбор', optional: true },
    { id: '2', type: 'point', lane: 'a', name: 'Запись', note: 'по телефону' },
    { id: 'С1', type: 'event', lane: 'b', name: 'Сигнал МИС', role: 'внешний сигнал' },
  ],
  links: [{ from: '1', to: '2', type: 'ток' }],
}

const clinicMap = () => db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
// Карта, которую записал сервер.
const written = () =>
  z
    .object({
      nodes: z.array(z.looseObject({ id: z.string() })),
      links: z.array(z.looseObject({ from: z.string(), to: z.string() })).optional(),
    })
    .parse(JSON.parse(clinicMap()?.content ?? ''))
const nodeIds = () => written().nodes.map(({ id }) => id)

beforeEach(() => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { content: JSON.stringify(CONTENT) },
  })
})

afterEach(() => act(() => useSaveStatus.getState().setStatus({ kind: 'idle' })))

const panel = () => within(screen.getByRole('complementary', { name: 'Элемент карты' }))
const props = () => within(panel().getByRole('region', { name: 'Свойства' }))
const canvas = () => within(screen.getByRole('region', { name: 'Запись к врачу' }))
// Уведомление по его тексту: у каждого своё «Отменить».
function toast(text: string) {
  const item = screen.getAllByRole('listitem').find((row) => within(row).queryByText(text))
  if (!item) throw new Error(`Нет уведомления «${text}»`)
  return within(item)
}

async function open(element: string) {
  const user = userEvent.setup()
  const { router, container } = renderApp(`${CLINIC}/elements/${element}`)
  await screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 })
  return { user, container, path: () => decodeURI(router.state.location.pathname) }
}

describe('правка в панели элемента', () => {
  it('имя — полем в шапке: Enter пишет, знак на карте с новым именем; пустое не пишется — что сделать', {
    timeout: 20_000,
  }, async () => {
    const { user, container } = await open('point-1')
    const name = panel().getByRole('textbox', { name: 'Имя точки' })
    expect(name).toHaveValue('Выбор')
    expect(panel().getByRole('heading', { level: 2, name: 'Выбор' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.clear(name)
    await user.keyboard('{Enter}')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Укажите имя точки')
    await user.keyboard('{Escape}')
    expect(name).toHaveValue('Выбор')
    expect(name).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()

    await user.type(name, ' врача{Enter}')
    await waitFor(() => expect(written().nodes[0]).toMatchObject({ name: 'Выбор врача' }))
    expect(await canvas().findByRole('button', { name: 'Точка «Выбор врача»' })).toBeInTheDocument()
    expect(panel().getByRole('heading', { level: 2, name: 'Выбор врача' })).toBeInTheDocument()
  })

  it('свойство — полем: пустое снимает поле; «Не заполнено» открывает его, ушли ни с чем — снова плашка', {
    timeout: 20_000,
  }, async () => {
    const { user } = await open('point-2')
    const note = props().getByRole('textbox', { name: 'Уточнение' })
    expect(note).toHaveValue('по телефону')
    expect(props().queryByRole('button', { name: 'Заполнить: Уточнение' })).not.toBeInTheDocument()

    await user.clear(note)
    await user.tab()
    await waitFor(() => expect(written().nodes[1]).not.toHaveProperty('note'))
    const fill = await props().findByRole('button', { name: 'Заполнить: Уточнение' })
    expect(props().getByText('Не заполнено')).toBeVisible()

    await user.click(fill)
    expect(props().getByRole('textbox', { name: 'Уточнение' })).toHaveFocus()
    expect(props().queryByRole('button', { name: 'Заполнить: Уточнение' })).not.toBeInTheDocument()
    await user.tab()
    expect(props().queryByRole('textbox', { name: 'Уточнение' })).not.toBeInTheDocument()

    await user.click(props().getByRole('button', { name: 'Заполнить: Уточнение' }))
    await user.keyboard('по почте{Enter}')
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ note: 'по почте' }))
    expect(props().queryByRole('button', { name: 'Заполнить: Уточнение' })).not.toBeInTheDocument()
  })

  it('пустые поля — по виду узла: «Когда бывает» у опциональной точки, источник и код у внешнего сигнала', async () => {
    const chips = () =>
      props()
        .getAllByRole('button', { name: /^Заполнить: / })
        .map((chip) => chip.textContent)

    await open('point-1')
    expect(chips()).toEqual(['Основание', 'Граница', 'Когда бывает', 'Уточнение'])
  })

  it('событие — внешний сигнал: источник и код сигнала', async () => {
    await open('event-С1')
    expect(
      props()
        .getAllByRole('button', { name: /^Заполнить: / })
        .map((chip) => chip.textContent),
    ).toEqual(['Система-источник', 'Код сигнала', 'Уточнение'])
    expect(panel().getByRole('textbox', { name: 'Что произошло' })).toHaveValue('Сигнал МИС')
  })

  it('«Ещё» → «Удалить»: узла и его линий нет, панель ушла; «Отменить» в уведомлении возвращает', async () => {
    const { user, path } = await open('point-2')

    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('menuitem', { name: 'Удалить' }))

    await waitFor(() => expect(path()).toBe(CLINIC))
    expect(screen.queryByRole('complementary', { name: 'Элемент карты' })).not.toBeInTheDocument()
    await waitFor(() => expect(nodeIds()).toEqual(['1', 'С1']))
    expect(written().links).toEqual([])
    expect(canvas().queryByRole('button', { name: 'Точка «Запись»' })).not.toBeInTheDocument()
    expect(await screen.findByText('Точка удалена')).toBeVisible()

    await user.click(toast('Точка удалена').getByRole('button', { name: 'Отменить' }))
    await waitFor(() => expect(nodeIds()).toEqual(['1', 'С1', '2']))
    expect(written().links).toEqual(CONTENT.links)
    expect(await canvas().findByRole('button', { name: 'Точка «Запись»' })).toBeInTheDocument()
    expect(screen.queryByText('Точка удалена')).not.toBeInTheDocument()
  })

  it('Delete удаляет выбранный знак; в поле клавиша у поля', async () => {
    const { user, path } = await open('event-С1')

    panel().getByRole('textbox', { name: 'Что произошло' }).focus()
    await user.keyboard('{Delete}')
    expect(path()).toBe(`${CLINIC}/elements/event-С1`)

    panel().getByRole('button', { name: 'Ещё' }).focus()
    await user.keyboard('{Delete}')
    await waitFor(() => expect(path()).toBe(CLINIC))
    await waitFor(() => expect(nodeIds()).toEqual(['1', '2']))
    expect(await screen.findByText('Событие удалено')).toBeVisible()
  })

  it('«Отменить» после новой правки — уже не отменить: так и сказано, узла нет', async () => {
    const { user } = await open('point-2')
    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('menuitem', { name: 'Удалить' }))
    await screen.findByText('Точка удалена')

    await user.click(canvas().getByRole('button', { name: 'Точка «Выбор»' }))
    const name = await screen.findByRole('textbox', { name: 'Имя точки' })
    await user.type(name, ' врача{Enter}')
    await waitFor(() => expect(written().nodes[0]).toMatchObject({ name: 'Выбор врача' }))

    await user.click(toast('Точка удалена').getByRole('button', { name: 'Отменить' }))
    expect(
      await screen.findByText('Правку уже не отменить: после неё карту изменили'),
    ).toBeVisible()
    expect(nodeIds()).toEqual(['1', 'С1'])
  })

  it('удаление не записалось — уведомления нет, в шапке «Правка не записана»; Ctrl+Z возвращает знак', async () => {
    server.use(http.post(CHANGES, () => HttpResponse.error()))
    const { user, path } = await open('point-2')

    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('menuitem', { name: 'Удалить' }))

    await waitFor(() => expect(path()).toBe(CLINIC))
    expect(await within(screen.getByRole('banner')).findByText('Правка не записана')).toBeVisible()
    expect(screen.queryByText('Точка удалена')).not.toBeInTheDocument()
    expect(canvas().queryByRole('button', { name: 'Точка «Запись»' })).not.toBeInTheDocument()
    expect(nodeIds()).toEqual(['1', '2', 'С1'])

    await user.keyboard('{Control>}z{/Control}')
    expect(await canvas().findByRole('button', { name: 'Точка «Запись»' })).toBeInTheDocument()
  })

  it('устойчивую карту только читают: имя и свойства текстом, «Ещё» и «Не заполнено» нет', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { status: 'stable' },
    })
    const { user, path } = await open('point-2')

    expect(panel().getByRole('heading', { level: 2, name: 'Запись' })).toBeVisible()
    // Комментируют и устойчивую карту: поле комментария — не правка.
    expect(
      panel().queryByRole('textbox', { name: (name) => name !== 'Комментарий' }),
    ).not.toBeInTheDocument()
    expect(panel().queryByRole('combobox')).not.toBeInTheDocument()
    expect(panel().queryByRole('button', { name: 'Ещё' })).not.toBeInTheDocument()
    expect(props().getByText('по телефону')).toBeVisible()
    expect(props().getByText('Пациент')).toBeVisible()

    await user.keyboard('{Delete}')
    expect(path()).toBe(`${CLINIC}/elements/point-2`)
  })
})

describe('блок под точкой', () => {
  it('«+» добавляет пункт и пишет подраздел; таблица и мысли — текстом на своих местах', async () => {
    const [first, second, ...others] = CONTENT.nodes
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: {
        content: JSON.stringify({
          ...CONTENT,
          nodes: [
            first,
            {
              ...second,
              actions: ['звонит в клинику'],
              table: { columns: ['Есть окно?'], rows: [{ cells: ['да'], verdict: 'записать' }] },
              thoughts: ['хочу быстрее'],
            },
            ...others,
          ],
        }),
      },
    })
    const { user } = await open('point-2')
    const block = within(panel().getByRole('region', { name: 'Блок под точкой' }))
    expect(block.getAllByRole('heading', { level: 4 }).map((group) => group.textContent)).toEqual([
      'Вход',
      'Действия',
      'Таблица решений',
      'Мысли',
    ])
    expect(block.getByText('Выход точки «Выбор»')).toBeVisible()
    expect(block.getByRole('textbox', { name: 'Действия' })).toHaveValue('звонит в клинику')
    expect(block.getByRole('cell', { name: 'записать' })).toBeVisible()
    expect(block.getByText('хочу быстрее')).toBeVisible()

    await user.click(block.getByRole('button', { name: 'Добавить вход' }))
    await user.keyboard('направление{Enter}')
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ in: ['направление'] }))
    expect(await block.findByRole('textbox', { name: 'Вход' })).toHaveValue('направление')
    expect(block.getByRole('button', { name: 'Добавить вход' })).toHaveFocus()
    expect(block.queryByText('Выход точки «Выбор»')).not.toBeInTheDocument()

    await user.click(block.getByRole('button', { name: 'Удалить из раздела: звонит в клинику' }))
    await waitFor(() => expect(written().nodes[1]).not.toHaveProperty('actions'))
    expect(await block.findByRole('button', { name: 'Заполнить: Действия' })).toHaveFocus()
  })
})

describe('каналы точки', () => {
  it('новое имя заводит канал карты — id латиницей из имени — и ставит его к точке', async () => {
    const { user } = await open('point-2')
    const block = within(panel().getByRole('region', { name: 'Блок под точкой' }))
    await user.click(block.getByRole('button', { name: 'Заполнить: Каналы' }))
    await user.keyboard('Телеграм{Enter}')

    await waitFor(() =>
      expect(
        z
          .object({ channels: z.array(z.unknown()), nodes: z.array(z.unknown()) })
          .parse(JSON.parse(clinicMap()?.content ?? '')),
      ).toMatchObject({
        channels: [{ id: 'telegram', name: 'Телеграм' }],
        nodes: [{ id: '1' }, { id: '2', channels: ['telegram'] }, { id: 'С1' }],
      }),
    )
    expect(await block.findByText('Телеграм')).toBeVisible()
  })
})

describe('снять линию', () => {
  it('«Ещё» → «Удалить» в панели линии: линии нет, панель ушла, узлы на месте; «Отменить» её возвращает', async () => {
    const { user, container, path } = await open('link-1>2')
    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    expect(screen.getByRole('menu', { name: 'Выбор → Запись' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('menu', { name: 'Выбор → Запись' }))
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Удалить'])
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('menuitem', { name: 'Удалить' }))
    await waitFor(() => expect(written().links).toBeUndefined())
    expect(path()).toBe(CLINIC)
    expect(nodeIds()).toEqual(['1', '2', 'С1'])
    await user.click(toast('Линия удалена').getByRole('button', { name: 'Отменить' }))
    await waitFor(() => expect(written().links).toEqual([{ from: '1', to: '2', type: 'ток' }]))
  })

  it('Delete снимает выбранную линию, остальные линии — как были', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: {
        content: JSON.stringify({
          ...CONTENT,
          links: [
            { from: '1', to: '2', type: 'ток' },
            { from: '2', to: 'С1', type: 'ток' },
          ],
        }),
      },
    })
    const { user, path } = await open('link-1>2')
    await user.keyboard('{Delete}')
    await waitFor(() => expect(written().links).toEqual([{ from: '2', to: 'С1', type: 'ток' }]))
    expect(path()).toBe(CLINIC)
  })

  it('устойчивую карту только читают: у линии «Ещё» нет, Delete линию не снимает', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { status: 'stable' },
    })
    const { user, path } = await open('link-1>2')
    expect(panel().queryByRole('button', { name: 'Ещё' })).not.toBeInTheDocument()
    await user.keyboard('{Delete}')
    expect(path()).toBe(`${CLINIC}/elements/link-1>2`)
  })
})

describe('выборы и признаки в свойствах', () => {
  const chips = () =>
    props()
      .queryAllByRole('button', { name: /^(Заполнить|Включить): / })
      .map((chip) => chip.getAttribute('aria-label'))
  const options = (name: string) =>
    within(screen.getByRole('listbox', { name }))
      .getAllByRole('option')
      .map((option) => option.textContent)

  it('признак — переключателем: выключенный уходит плашкой «Включить», плашка включает; фокус идёт за ним', async () => {
    const { user, container } = await open('point-1')
    const optional = props().getByRole('switch', { name: 'Опциональная' })
    expect(optional).toBeChecked()
    expect(chips()).toEqual([
      'Заполнить: Основание',
      'Заполнить: Граница',
      'Заполнить: Когда бывает',
      'Включить: Вне контроля',
      'Включить: В разработке',
      'Заполнить: Уточнение',
    ])
    await expectNoA11yViolations(container)

    await user.click(optional)
    await waitFor(() => expect(written().nodes[0]).not.toHaveProperty('optional'))
    expect(props().getByRole('button', { name: 'Включить: Опциональная' })).toHaveFocus()
    expect(props().queryByRole('switch')).not.toBeInTheDocument()
    expect(chips()).not.toContain('Заполнить: Когда бывает')

    await user.keyboard('{Enter}')
    await waitFor(() => expect(written().nodes[0]).toMatchObject({ optional: true }))
    expect(props().getByRole('switch', { name: 'Опциональная' })).toHaveFocus()
    expect(chips()).toContain('Заполнить: Когда бывает')
  })

  it('«Вне контроля» пишет «вне контроля» и открывает «Почему вне контроля»; «В разработке» — флажок', async () => {
    const { user } = await open('point-2')
    await user.click(props().getByRole('button', { name: 'Включить: Вне контроля' }))
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ control: 'вне контроля' }))
    expect(props().getByRole('switch', { name: 'Вне контроля' })).toHaveFocus()
    expect(chips()).toContain('Заполнить: Почему вне контроля')

    await user.click(props().getByRole('button', { name: 'Включить: В разработке' }))
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ wip: true }))
    expect(props().getByRole('switch', { name: 'В разработке' })).toBeChecked()
  })

  it('выбор — списком: плашка его раскрывает, пункт пишется и встаёт на место; «Не указано» снимает поле', async () => {
    const { user, container } = await open('point-2')
    await user.click(props().getByRole('button', { name: 'Заполнить: Основание' }))
    const opened = props().getByRole('combobox', { name: 'Основание' })
    expect(opened).toHaveFocus()
    expect(opened).toHaveAttribute('aria-expanded', 'true')
    expect(options('Основание')).toEqual(['Не указано', 'Решение', 'Изменение', 'Контакт'])
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('option', { name: 'Изменение' }))
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ basis: 'изменение' }))
    const placed = props().getByRole('combobox', { name: 'Основание' })
    expect(placed).toHaveTextContent('Изменение')
    expect(placed).toHaveFocus()
    expect(chips()).not.toContain('Заполнить: Основание')

    await user.keyboard('{Enter}{ArrowUp}{ArrowUp}{Enter}')
    await waitFor(() => expect(written().nodes[1]).not.toHaveProperty('basis'))
    expect(props().getByRole('button', { name: 'Заполнить: Основание' })).toHaveFocus()
  })

  it('выбор, открытый плашкой, из которого ушли ни с чем, снова плашка; тот же пункт не пишется', async () => {
    const { user } = await open('point-2')
    const writes = vi.fn()
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/changes')) writes()
    })
    await user.click(props().getByRole('button', { name: 'Заполнить: Граница' }))
    expect(options('Граница')).toEqual(['Не указано', 'Начало', 'Продолжение'])
    await user.click(screen.getByRole('option', { name: 'Не указано' }))
    await user.tab()
    expect(props().queryByRole('combobox', { name: 'Граница' })).not.toBeInTheDocument()
    expect(chips()).toContain('Заполнить: Граница')

    const lane = props().getByRole('combobox', { name: 'Дорожка' })
    await user.click(lane)
    await user.click(screen.getByRole('option', { name: 'Пациент' }))
    server.events.removeAllListeners('request:start')
    expect(writes).not.toHaveBeenCalled()
  })

  it('дорожка — выбором: узел переезжает на неё одной дорожкой, без столбца', async () => {
    const { user } = await open('point-2')
    const lane = props().getByRole('combobox', { name: 'Дорожка' })
    expect(lane).toHaveTextContent('Пациент')
    await user.click(lane)
    expect(options('Дорожка')).toEqual(['Пациент', 'Клиника'])
    await user.click(screen.getByRole('option', { name: 'Клиника' }))
    await waitFor(() => expect(written().nodes[1]).toMatchObject({ lane: 'b' }))
    expect(written().nodes[1]).not.toHaveProperty('at')
    expect(props().getByRole('combobox', { name: 'Дорожка' })).toHaveTextContent('Клиника')
  })

  it('назначение события — выбором; у вехи — точка вехи из точек карты', async () => {
    const { user } = await open('event-С1')
    const role = props().getByRole('combobox', { name: 'Назначение' })
    expect(role).toHaveTextContent('Внешний сигнал')
    await user.click(role)
    await user.click(screen.getByRole('option', { name: 'Веха' }))
    await waitFor(() => expect(written().nodes[2]).toMatchObject({ role: 'веха' }))
    expect(chips()).toEqual(['Заполнить: Точка вехи', 'Заполнить: Уточнение'])

    await user.click(props().getByRole('button', { name: 'Заполнить: Точка вехи' }))
    expect(options('Точка вехи')).toEqual(['Не указано', 'Выбор, 1', 'Запись, 2'])
    await user.click(screen.getByRole('option', { name: 'Запись, 2' }))
    await waitFor(() => expect(written().nodes[2]).toMatchObject({ attach: '2' }))
    expect(props().getByRole('combobox', { name: 'Точка вехи' })).toHaveTextContent('Запись, 2')
  })
})

describe('«Соединить» и «Перенести» из «Ещё»', () => {
  const CONNECT = 'Выберите второй узел: нажатием или стрелками и Enter'
  const MOVE = 'Выберите дорожку и столбец: нажатием или стрелками и Enter'

  async function menu(user: ReturnType<typeof userEvent.setup>, item: string) {
    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('menuitem', { name: item }))
  }

  it('«Соединить»: строка режима, фокус на знаке; нажатие на второй узел — линия тока, режим вышел', async () => {
    const { user, container, path } = await open('event-С1')

    await menu(user, 'Соединить')
    expect(screen.getByText(CONNECT)).toHaveAttribute('role', 'status')
    expect(canvas().getByRole('button', { name: 'Событие «Сигнал МИС»' })).toHaveFocus()
    await expectNoA11yViolations(container)

    // В узел 2 уже ведёт линия из 1 — это другая линия.
    await user.click(canvas().getByRole('button', { name: 'Точка «Запись»' }))
    await waitFor(() =>
      expect(written().links).toEqual([...CONTENT.links, { from: 'С1', to: '2', type: 'ток' }]),
    )
    expect(screen.queryByText(CONNECT)).not.toBeInTheDocument()
    expect(path()).toBe(`${CLINIC}/elements/event-С1`)
  })

  it('«Соединить» с клавиатуры: стрелка к узлу и Enter; из узла уже идёт другая линия', async () => {
    const { user } = await open('point-1')
    await menu(user, 'Соединить')

    await user.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => expect(written().links).toHaveLength(2))
    expect(written().links?.at(-1)).toEqual({ from: '1', to: 'С1', type: 'ток' })
  })

  it('такая линия уже есть — режим остаётся и просит другой узел; тот же узел не в счёт; Esc выходит, выбор остаётся', async () => {
    const posted = vi.fn()
    server.use(
      http.post(CHANGES, () => {
        posted()
        return HttpResponse.error()
      }),
    )
    const { user, path } = await open('point-1')
    await menu(user, 'Соединить')

    await user.click(canvas().getByRole('button', { name: 'Точка «Выбор»' }))
    expect(screen.getByText(CONNECT)).toBeInTheDocument()
    await user.click(canvas().getByRole('button', { name: 'Точка «Запись»' }))
    expect(screen.getByText('Выберите другой узел: такая линия уже есть')).toHaveAttribute(
      'role',
      'status',
    )
    expect(path()).toBe(`${CLINIC}/elements/point-1`)

    await user.keyboard('{Escape}')
    expect(screen.queryByText(/^Выберите/)).not.toBeInTheDocument()
    expect(path()).toBe(`${CLINIC}/elements/point-1`)
    expect(posted).not.toHaveBeenCalled()
  })

  it('«Перенести»: место стрелками и Enter — узел на другой дорожке, режим вышел', async () => {
    const { user, container } = await open('point-1')

    await menu(user, 'Перенести')
    expect(screen.getByText(MOVE)).toHaveAttribute('role', 'status')
    expect(screen.getByRole('button', { name: MOVE })).toHaveFocus()
    await expectNoA11yViolations(container)

    await user.keyboard('{ArrowDown}{Enter}')
    // Столбец — правее события: место ищется по карте без самого узла.
    await waitFor(() => expect(written().nodes[0]).toMatchObject({ id: '1', lane: 'b', at: 2 }))
    expect(screen.queryByText(MOVE)).not.toBeInTheDocument()
  })

  it('«Отмена» в строке режима выходит из «Перенести» без правки; выбрали другой элемент — режима нет', async () => {
    const posted = vi.fn()
    server.use(
      http.post(CHANGES, () => {
        posted()
        return HttpResponse.error()
      }),
    )
    const { user } = await open('point-1')

    await menu(user, 'Перенести')
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(screen.queryByText(MOVE)).not.toBeInTheDocument()

    await menu(user, 'Соединить')
    expect(screen.getByText(CONNECT)).toBeInTheDocument()
    // Дорожка на карте в режиме не выбирается: выбрать нужно узел.
    await user.click(canvas().getByRole('button', { name: 'Пациент' }))
    expect(screen.getByText(CONNECT)).toBeInTheDocument()
    await user.click(panel().getByRole('button', { name: 'Открыть дорожку: Пациент' }))
    await waitFor(() => expect(screen.queryByText(CONNECT)).not.toBeInTheDocument())
    expect(posted).not.toHaveBeenCalled()
  })
})

describe('кнопки у выбранного знака и меню знака на холсте', () => {
  const near = (name: string) => within(screen.getByRole('toolbar', { name }))
  const items = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

  it('у выбранного знака — «Удалить» и «Ещё»; «Удалить» уносит знак, фокус — на знак карты, а не на страницу', async () => {
    const { user, container, path } = await open('point-2')
    expect(near('Точка «Запись»').getByRole('button', { name: 'Удалить' })).toBeVisible()
    expect(near('Точка «Запись»').getByRole('button', { name: 'Ещё' })).toHaveAttribute(
      'aria-haspopup',
      'menu',
    )
    await expectNoA11yViolations(container)

    await user.click(near('Точка «Запись»').getByRole('button', { name: 'Удалить' }))
    await waitFor(() => expect(path()).toBe(CLINIC))
    await waitFor(() => expect(nodeIds()).toEqual(['1', 'С1']))
    expect(await screen.findByText('Точка удалена')).toBeVisible()
    await waitFor(() =>
      expect(canvas().getByRole('button', { name: 'Точка «Выбор»' })).toHaveFocus(),
    )
  })

  it('правая кнопка мыши на знаке выбирает его и открывает меню знака: те же пункты, фокус на первом', async () => {
    const { path } = await open('point-2')

    // Меню браузера не открывается: нажатие отдано меню знака.
    expect(fireEvent.contextMenu(canvas().getByRole('button', { name: 'Точка «Выбор»' }))).toBe(
      false,
    )
    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/point-1`))
    const menu = await screen.findByRole('menu', { name: 'Выбор' })
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Соединить', 'Перенести', 'Удалить'])
    await waitFor(() =>
      expect(within(menu).getByRole('menuitem', { name: 'Соединить' })).toHaveFocus(),
    )
  })

  it('Shift+F10 и клавиша меню на знаке в фокусе открывают меню знака; Esc его закрывает', async () => {
    const { user } = await open('point-2')
    canvas().getByRole('button', { name: 'Точка «Запись»' }).focus()

    await user.keyboard('{Shift>}{F10}{/Shift}')
    expect(await screen.findByRole('menu', { name: 'Запись' })).toBeInTheDocument()
    expect(items()).toContain('Перенести')
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Запись' })).not.toBeInTheDocument(),
    )

    canvas().getByRole('button', { name: 'Точка «Запись»' }).focus()
    await user.keyboard('{ContextMenu}')
    expect(await screen.findByRole('menu', { name: 'Запись' })).toBeInTheDocument()
  })

  it('«Перенести» из меню знака включает выбор места; в режиме кнопок у знака нет', async () => {
    const { user } = await open('point-2')
    canvas().getByRole('button', { name: 'Точка «Запись»' }).focus()
    await user.keyboard('{Shift>}{F10}{/Shift}')
    await user.click(await screen.findByRole('menuitem', { name: 'Перенести' }))

    expect(screen.getByRole('button', { name: /^Выберите дорожку и столбец/ })).toHaveFocus()
    expect(screen.queryByRole('toolbar', { name: 'Точка «Запись»' })).not.toBeInTheDocument()
  })

  it('устойчивую карту только читают: кнопок у знака нет, правая кнопка меню не открывает', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { status: 'stable' },
    })
    await open('point-2')

    expect(screen.queryByRole('toolbar', { name: 'Точка «Запись»' })).not.toBeInTheDocument()
    fireEvent.contextMenu(canvas().getByRole('button', { name: 'Точка «Выбор»' }))
    await waitFor(() =>
      expect(panel().getByRole('heading', { level: 2, name: 'Выбор' })).toBeInTheDocument(),
    )
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('после меню знака обычное нажатие на знак меню не открывает', async () => {
    const { user } = await open('point-2')
    fireEvent.contextMenu(canvas().getByRole('button', { name: 'Точка «Выбор»' }))
    expect(await screen.findByRole('menu', { name: 'Выбор' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(canvas().getByRole('button', { name: 'Точка «Запись»' }))
    await user.click(canvas().getByRole('button', { name: 'Точка «Выбор»' }))
    expect(await screen.findByRole('toolbar', { name: 'Точка «Выбор»' })).toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('в режиме «Соединить» правая кнопка меню знака не открывает', async () => {
    const { user } = await open('point-2')
    await user.click(panel().getByRole('button', { name: 'Ещё' }))
    await user.click(screen.getByRole('menuitem', { name: 'Соединить' }))

    expect(fireEvent.contextMenu(canvas().getByRole('button', { name: 'Точка «Выбор»' }))).toBe(
      true,
    )
    expect(screen.queryByRole('menu', { name: 'Выбор' })).not.toBeInTheDocument()
    expect(
      screen.getByText('Выберите второй узел: нажатием или стрелками и Enter'),
    ).toBeInTheDocument()
  })
})
