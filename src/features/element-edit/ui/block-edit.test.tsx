import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { XpmMap, XpmNode } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapEdit } from '../model/map-edit'
import { BlockEdit, type PlainSection } from './block-edit'

const TITLE = {
  channels: 'Каналы',
  in: 'Вход',
  actions: 'Действия',
  barriers: 'Барьеры',
  means: 'Средства',
  out: 'Выход',
} as const

// Точка 2 — после точки 1 той же дорожки: ток из 1 в 2.
const MAP: XpmMap = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
  channels: [
    { id: 'mail', name: 'Почта' },
    { id: 'phone', name: 'Телефон' },
  ],
  nodes: [{ id: '1', type: 'point', lane: 'a', name: 'Выбор врача', out: ['направление'] }],
  links: [{ from: '1', to: '2', type: 'ток' }],
}

interface Setup {
  table?: PlainSection | null
  rest?: readonly PlainSection[]
  map?: XpmMap
}

function setup(fields: Partial<XpmNode>, { table = null, rest = [], map = MAP }: Setup = {}) {
  const record = vi.fn<MapEdit['record']>(() => Promise.resolve(null))
  const edit: MapEdit = {
    map: 'zapis-k-vrachu',
    editable: true,
    held: false,
    record,
    undo: vi.fn(),
    begin: vi.fn(),
  }
  const block = (own: Partial<XpmNode>) => {
    const node: XpmNode = { id: '2', type: 'point', lane: 'a', name: 'Запись', ...own }
    return (
      <BlockEdit
        edit={edit}
        element={{ kind: 'point', node, lane: map.lanes[0] }}
        map={{ ...map, nodes: [...map.nodes, node] }}
        title={(field) => TITLE[field]}
        table={table}
        rest={rest}
      />
    )
  }
  const view = render(block(fields))
  // Карта пришла с правкой: блок показывает новый список.
  const update = (own: Partial<XpmNode>) => view.rerender(block(own))
  // Что ушло на запись: поле и список целиком.
  const sent = () => record.mock.calls.map(([draft]) => [draft.target.field, draft.value])
  return { ...view, record, sent, update, user: userEvent.setup() }
}

const headings = () =>
  screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)
// Строка пункта по тексту в его поле; у средства снятия — его строка, а не строка барьера.
const item = (value: string) => {
  const row = screen
    .getAllByRole('listitem')
    .filter((each) => within(each).queryByDisplayValue(value) !== null)
    .at(-1)
  if (!row) throw new Error(`Нет пункта «${value}»`)
  return row
}

describe('блок под точкой в правке', () => {
  it('пустые подразделы — плашками «Не заполнено»; пустой вход — выходом предыдущей точки', async () => {
    const { container, record } = setup({})

    expect(headings()).toEqual(['Вход'])
    expect(screen.getByText('Выход точки «Выбор врача»')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Добавить вход' })).toBeVisible()
    expect(screen.getByText('Не заполнено')).toBeVisible()
    expect(
      screen
        .getAllByRole('button', { name: /^Заполнить: / })
        .map((chip) => chip.getAttribute('aria-label')),
    ).toEqual([
      'Заполнить: Каналы',
      'Заполнить: Действия',
      'Заполнить: Барьеры',
      'Заполнить: Средства',
      'Заполнить: Выход',
    ])
    expect(record).not.toHaveBeenCalled()
    await expectNoA11yViolations(container)
  })

  it('без предыдущей точки пустой вход — тоже плашкой', () => {
    setup({}, { map: { ...MAP, links: [] } })
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Заполнить: Вход' })).toBeVisible()
  })

  it('плашка открывает поле с курсором; Enter пишет подраздел целиком, фокус — на «+»', async () => {
    const { user, sent, update } = setup({})

    await user.click(screen.getByRole('button', { name: 'Заполнить: Действия' }))
    expect(screen.getByRole('textbox', { name: 'Действия' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Заполнить: Действия' })).not.toBeInTheDocument()
    await user.keyboard('  звонит в клинику {Enter}')
    expect(sent()).toEqual([['actions', ['звонит в клинику']]])
    expect(screen.getByRole('button', { name: 'Добавить действие' })).toHaveFocus()
    expect(headings()).toEqual(['Вход', 'Действия'])

    update({ actions: ['звонит в клинику'] })
    expect(screen.getByRole('button', { name: 'Добавить действие' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Добавить действие' }))
    await user.keyboard('ждёт ответа{Enter}')
    expect(sent()[1]).toEqual(['actions', ['звонит в клинику', 'ждёт ответа']])

    // Действия убрали с карты — подраздел снова плашкой.
    update({})
    expect(headings()).toEqual(['Вход'])
    expect(screen.getByRole('button', { name: 'Заполнить: Действия' })).toBeVisible()
  })

  it('новый пункт: Esc убирает поле — фокус на плашке; ушли ни с чем — плашка на месте', async () => {
    const { user, record } = setup({})

    await user.click(screen.getByRole('button', { name: 'Заполнить: Средства' }))
    await user.keyboard('сайт{Escape}')
    expect(screen.queryByRole('textbox', { name: 'Средства' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Заполнить: Средства' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Добавить вход' }))
    expect(screen.getByRole('textbox', { name: 'Вход' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Добавить вход' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Заполнить: Выход' }))
    await user.click(screen.getByText('Не заполнено'))
    expect(screen.getByRole('button', { name: 'Заполнить: Выход' })).toBeVisible()
    expect(record).not.toHaveBeenCalled()
  })

  it('новое средство — кандидатом, новый барьер — записью с текстом', async () => {
    const { user, sent } = setup({})

    await user.click(screen.getByRole('button', { name: 'Заполнить: Средства' }))
    await user.keyboard('сайт клиники{Enter}')
    await user.click(screen.getByRole('button', { name: 'Заполнить: Барьеры' }))
    await user.keyboard('{Enter}')
    expect(screen.getByRole('textbox', { name: 'Что мешает' })).toHaveAccessibleDescription(
      'Укажите, что мешает',
    )
    await user.keyboard('нет окон{Enter}')
    expect(sent()).toEqual([
      ['means', [{ text: 'сайт клиники', status: 'кандидат' }]],
      ['barriers', [{ text: 'нет окон' }]],
    ])
  })

  it('пункт правится на месте: пустой текст убирает его, длиннее предела — что сделать', async () => {
    const thing = { text: 'полис', nature: 'вещь' } as const
    const { user, sent, update } = setup({ in: ['направление', thing] })
    const first = screen.getByDisplayValue('направление')
    expect(within(item('полис')).getByText('вещь')).toBeVisible()

    await user.type(first, ' врача{Enter}')
    expect(first).toHaveFocus()
    update({ in: ['направление врача', thing] })
    await user.clear(screen.getByDisplayValue('полис'))
    await user.keyboard('{Enter}')
    update({ in: ['направление врача'] })
    await user.type(first, 'а'.repeat(120))
    await user.keyboard('{Enter}')
    expect(first).toHaveAccessibleDescription('Сократите до 120 знаков')

    expect(sent()).toEqual([
      ['in', ['направление врача', thing]],
      ['in', ['направление врача']],
    ])
  })

  it('канал и пометка — плашками в пункте: выбор пишет пункт, «Не указано» снимает канал', async () => {
    const { user, sent } = setup({
      in: [{ text: 'направление', channel: 'mail' }],
      actions: ['звонит'],
      means: [{ text: 'сайт', status: 'есть' }],
    })
    const input = within(item('направление'))
    const means = within(item('сайт'))
    expect(within(item('звонит')).queryByRole('combobox')).not.toBeInTheDocument()
    expect(input.queryByRole('combobox', { name: 'Пометка' })).not.toBeInTheDocument()
    expect(input.getByRole('combobox', { name: 'Канал' })).toHaveTextContent('Почта')
    expect(means.getByRole('combobox', { name: 'Канал' })).toHaveTextContent('Канал')
    expect(means.getByRole('combobox', { name: 'Пометка' })).toHaveTextContent('Есть')

    await user.click(input.getByRole('combobox', { name: 'Канал' }))
    await user.click(input.getByRole('option', { name: 'Не указано' }))
    await user.click(means.getByRole('combobox', { name: 'Пометка' }))
    await user.click(means.getByRole('option', { name: 'Строим' }))
    await user.click(means.getByRole('combobox', { name: 'Канал' }))
    await user.click(means.getByRole('option', { name: 'Телефон' }))
    await user.click(means.getByRole('combobox', { name: 'Пометка' }))
    await user.click(means.getByRole('option', { name: 'Есть' }))

    expect(sent()).toEqual([
      ['in', ['направление']],
      ['means', [{ text: 'сайт', status: 'строим' }]],
      ['means', [{ text: 'сайт', status: 'есть', channel: 'phone' }]],
    ])
  })

  it('канала нет на карте — выбор канала только у пункта, у которого он записан', () => {
    setup(
      { out: ['талон', { text: 'справка', channel: 'fax' }], actions: ['звонит'] },
      { map: { ...MAP, channels: [] } },
    )
    expect(within(item('талон')).queryByRole('combobox')).not.toBeInTheDocument()
    expect(within(item('справка')).getByRole('combobox', { name: 'Канал' })).toHaveTextContent(
      'fax',
    )
    expect(within(item('звонит')).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('«Действия» — по порядку с номером, как на карте: новый пункт — следующим, убрали первый — номера подряд', async () => {
    const site = { text: 'сайт клиники', status: 'есть' } as const
    const { user, update } = setup({
      actions: ['поиск врача', 'просмотр окон', 'ввод телефона'],
      means: [site],
    })
    const numbers = () => screen.getAllByText(/^\d+\.$/).map((number) => number.textContent)
    // Список подраздела — по тексту в поле его пункта.
    const listOf = (value: string) => {
      const list = screen
        .getAllByRole('list')
        .find((each) => within(each).queryByDisplayValue(value) !== null)
      if (!list) throw new Error(`Нет списка с пунктом «${value}»`)
      return list
    }
    expect(numbers()).toEqual(['1.', '2.', '3.'])
    // Порядок чтецу даёт нумерованный список, цифру он не читает.
    expect(listOf('поиск врача').tagName).toBe('OL')
    expect(screen.getByText('1.')).toHaveAttribute('aria-hidden', 'true')
    // У «Средств» номеров нет.
    expect(listOf('сайт клиники').tagName).toBe('UL')
    expect(within(item('сайт клиники')).queryByText(/^\d+\.$/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Добавить действие' }))
    expect(numbers()).toEqual(['1.', '2.', '3.', '4.'])
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: поиск врача' }))
    update({ actions: ['просмотр окон', 'ввод телефона'], means: [site] })
    expect(numbers()).toEqual(['1.', '2.'])
  })

  it('«×» убирает пункт: фокус — на «×» вставшего на его место, у последнего — соседа выше', async () => {
    const { user, sent, update } = setup({ out: ['талон', 'справка', 'полис'] })

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: талон' }))
    expect(sent()).toEqual([['out', ['справка', 'полис']]])
    update({ out: ['справка', 'полис'] })
    expect(screen.getByRole('button', { name: 'Удалить из раздела: справка' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: полис' }))
    expect(screen.getByRole('button', { name: 'Удалить из раздела: справка' })).toHaveFocus()
    expect(sent()[1]).toEqual(['out', ['справка']])
  })

  it('убрали единственный пункт — подраздел уходит в «Не заполнено», фокус на его плашке', async () => {
    const { user, sent, update } = setup({ out: ['талон'] })

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: талон' }))
    expect(sent()).toEqual([['out', null]])
    update({})
    expect(screen.getByRole('button', { name: 'Заполнить: Выход' })).toHaveFocus()
  })

  it('убрали единственный вход с подсказкой — вход на месте, фокус на его «+»', async () => {
    const { user, update } = setup({ in: ['направление'] })

    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: направление' }))
    update({})
    expect(screen.getByText('Выход точки «Выбор врача»')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Добавить вход' })).toHaveFocus()
  })

  it('барьер: что мешает — обязательно, основа и средства снятия с пометкой, «Удалить барьер»', async () => {
    const waiting = { text: 'лист ожидания', status: 'строим' } as const
    const { user, sent, update, container } = setup({
      barriers: [{ text: 'нет свободных окон', basis: 'гипотеза', remedies: [waiting] }],
    })
    const text = screen.getByRole('textbox', { name: 'Что мешает' })
    const remedy = () => within(item('лист ожидания'))
    expect(text).toHaveValue('нет свободных окон')
    expect(screen.getByRole('combobox', { name: 'Основа' })).toHaveTextContent('Гипотеза')
    expect(remedy().getByRole('combobox', { name: 'Пометка' })).toHaveTextContent('Строим')
    await expectNoA11yViolations(container)

    await user.clear(text)
    await user.keyboard('{Enter}')
    expect(text).toHaveAccessibleDescription('Укажите, что мешает')
    await user.keyboard('{Escape}')
    await user.type(text, ' днём{Enter}')
    const day = 'нет свободных окон днём'
    update({ barriers: [{ text: day, basis: 'гипотеза', remedies: [waiting] }] })

    await user.click(screen.getByRole('combobox', { name: 'Основа' }))
    await user.click(screen.getByRole('option', { name: 'Не указано' }))
    update({ barriers: [{ text: day, remedies: [waiting] }] })
    await user.click(remedy().getByRole('combobox', { name: 'Пометка' }))
    await user.click(remedy().getByRole('option', { name: 'Кандидат' }))
    const candidate = { text: 'лист ожидания', status: 'кандидат' } as const
    update({ barriers: [{ text: day, remedies: [candidate] }] })

    await user.click(screen.getByRole('button', { name: 'Добавить средство снятия' }))
    await user.keyboard('запись онлайн{Enter}')
    expect(screen.getByRole('button', { name: 'Добавить средство снятия' })).toHaveFocus()
    update({ barriers: [{ text: day, remedies: [candidate, 'запись онлайн'] }] })
    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: запись онлайн' }))
    expect(screen.getByRole('button', { name: 'Удалить из раздела: лист ожидания' })).toHaveFocus()
    update({ barriers: [{ text: day, remedies: [candidate] }] })
    await user.click(screen.getByRole('button', { name: 'Удалить из раздела: лист ожидания' }))
    expect(screen.getByRole('button', { name: 'Добавить средство снятия' })).toHaveFocus()
    update({ barriers: [{ text: day }] })
    await user.click(screen.getByRole('button', { name: `Удалить барьер: ${day}` }))

    expect(sent()).toEqual([
      ['barriers', [{ text: day, basis: 'гипотеза', remedies: [waiting] }]],
      ['barriers', [{ text: day, remedies: [waiting] }]],
      ['barriers', [{ text: day, remedies: [candidate] }]],
      ['barriers', [{ text: day, remedies: [candidate, 'запись онлайн'] }]],
      ['barriers', [{ text: day, remedies: [candidate] }]],
      ['barriers', [{ text: day }]],
      ['barriers', null],
    ])
  })

  it('средство снятия без пометки — кандидат; Esc в новом средстве — фокус на его «+»', async () => {
    const { user, record } = setup({
      barriers: [{ text: 'нет окон', remedies: ['лист ожидания'] }],
    })
    expect(
      within(item('лист ожидания')).getByRole('combobox', { name: 'Пометка' }),
    ).toHaveTextContent('Кандидат')
    expect(screen.getByRole('combobox', { name: 'Основа' })).toHaveTextContent('Не указано')

    await user.click(screen.getByRole('button', { name: 'Добавить средство снятия' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Добавить средство снятия' })).toHaveFocus()
    expect(record).not.toHaveBeenCalled()
  })

  it('каналы: плашка открывает поле; канал карты — к точке, новое имя — канал карты, потом к точке', async () => {
    const { user, sent, record, update } = setup({})
    record.mockImplementation((draft) =>
      Promise.resolve(
        draft.action === 'add'
          ? {
              n: 9,
              version: 9,
              items: [{ ref: 'xpm:channel:zapis-k-vrachu/telegram', op: 'добавление' as const }],
            }
          : null,
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Заполнить: Каналы' }))
    const field = screen.getByRole('combobox', { name: 'Каналы' })
    expect(field).toHaveFocus()
    expect(headings()).toEqual(['Каналы', 'Вход'])
    await user.keyboard('почта{Enter}')
    expect(sent()).toEqual([['channels', ['mail']]])
    update({ channels: ['mail'] })
    expect(screen.getByRole('listitem')).toHaveTextContent('Почта')

    await user.keyboard('Телеграм{Enter}')
    await waitFor(() => expect(sent()).toHaveLength(3))
    expect(sent().slice(1)).toEqual([
      [undefined, { name: 'Телеграм' }],
      ['channels', ['mail', 'telegram']],
    ])
    expect(record.mock.calls[1]?.[0].target.ref).toBe('xpm:channel:zapis-k-vrachu')

    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Добавить канал' })).toHaveFocus()
  })

  it('каналы: Esc в пустом поле — подраздел снова плашкой, фокус на ней; новый канал без ответа сервера не встаёт', async () => {
    const { user, sent } = setup({})
    await user.click(screen.getByRole('button', { name: 'Заполнить: Каналы' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Заполнить: Каналы' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Заполнить: Каналы' }))
    await user.keyboard('Телеграм{Enter}')
    await waitFor(() => expect(sent()).toEqual([[undefined, { name: 'Телеграм' }]]))
  })

  it('таблица решений — после действий, мысли и прочее, что правит агент, — после выхода', () => {
    setup(
      { actions: ['звонит'], out: ['талон'] },
      {
        table: { key: 'table', title: 'Таблица решений', body: 'таблица' },
        rest: [{ key: 'thoughts', title: 'Мысли', body: 'хочу быстрее' }],
      },
    )
    expect(headings()).toEqual(['Вход', 'Действия', 'Таблица решений', 'Выход', 'Мысли'])
    expect(screen.getByText('хочу быстрее')).toBeVisible()
  })
})
