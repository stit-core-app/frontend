import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import {
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

const PAGE = '/projects/clinic/maps/zapis-k-vrachu/changes'
const LIST = '/api/projects/:id/maps/:map/changes'
const DECIDE = '/api/projects/:id/maps/:map/changes/:n/decision'

interface Listed {
  n: number
  state: 'допущение' | 'столкновение'
  ref: string
  field?: string
  before?: unknown
  after?: unknown
  by?: string
}

const BARRIER = { text: '«Не понимаю, к какому врачу идти с моей жалобой»', remedies: [] }

const ASSUMED: Listed = {
  n: 31,
  state: 'допущение',
  ref: 'xpm:point:zapis-k-vrachu/2',
  field: 'barriers',
  before: [],
  after: [BARRIER],
}
const SECOND: Listed = {
  n: 32,
  state: 'допущение',
  ref: 'xpm:point:zapis-k-vrachu/3',
  field: 'means',
  before: ['звонок'],
  after: ['обратный звонок'],
}
const CLASH: Listed = {
  n: 40,
  state: 'столкновение',
  ref: 'xpm:point:zapis-k-vrachu/4',
  field: 'means',
  before: ['МИС сети'],
  after: ['МИС сети', 'второй администратор'],
}

// Лист правок бэкенда: правки под отбором и счётчики по всему журналу.
function listed(changes: readonly Listed[], counts: Partial<Record<string, number>> = {}) {
  const assumed = changes.filter(({ state }) => state === 'допущение').length
  const collisions = changes.length - assumed
  server.use(
    http.get(LIST, () =>
      HttpResponse.json({
        data: {
          map: 'zapis-k-vrachu',
          version: 42,
          counts: {
            pending: changes.length,
            assumed,
            collisions,
            confirmed: 0,
            rejected: 0,
            matched: changes.length,
            ...counts,
          },
          changes: changes.map(({ n, state, ref, field, before, after, by }) => ({
            n,
            at: '2026-11-29T17:50:00+03:00',
            by: by ?? 'агент',
            action: 'edit',
            state,
            decided: null,
            items: [{ ref, field, op: 'изменение', before, after }],
            decides: [],
          })),
        },
        page: 1,
        size: 100,
      }),
    ),
  )
}

const decided = (n: number, state: 'подтверждено' | 'отклонено') =>
  HttpResponse.json({
    data: { n: 50, version: 50, state: null, items: [], decided: { n, state } },
  })

// Отмена ответа — правка undo карты с номером правки ответа; что ушло, тест смотрит в списке.
function undone() {
  const asked: unknown[] = []
  server.use(
    http.post(LIST, async ({ request }) => {
      asked.push(await request.json())
      return HttpResponse.json({ data: { n: 51, version: 51, state: null, items: [] } })
    }),
  )
  return asked
}

const undoOf = (n: number): unknown =>
  expect.objectContaining({ action: 'undo', target: { ref: 'xpm:map:zapis-k-vrachu' }, value: n })

// Лист из готовых правок — для строк, которых не дают допущения и столкновения listed(): элемента на карте нет,
// значения не списком, правка человека, место с действующей правкой.
function journal(changes: readonly Record<string, unknown>[]) {
  server.use(
    http.get(LIST, () =>
      HttpResponse.json({
        data: {
          map: 'zapis-k-vrachu',
          version: 42,
          counts: {
            pending: changes.length,
            assumed: changes.length,
            collisions: 0,
            confirmed: 0,
            rejected: 0,
            matched: changes.length,
          },
          changes: changes.map((change, index) => ({
            n: 60 + index,
            at: '2026-11-29T17:50:00+03:00',
            by: 'агент',
            action: 'edit',
            state: 'допущение',
            decided: null,
            items: [],
            decides: null,
            ...change,
          })),
        },
        page: 1,
        size: 100,
      }),
    ),
  )
}

const heading = (count: number) =>
  screen.findByRole('heading', { level: 1, name: `Неразобранные правки: ${count}` })

describe('лист «Правки»', () => {
  it('заголовок — число неразобранных; строка — где, что и кто; отбор — одна группа', async () => {
    listed([ASSUMED, SECOND])
    const { container } = renderApp(PAGE)

    expect(await heading(2)).toBeInTheDocument()
    const filters = screen.getByRole('group', { name: 'Неразобранные правки: 2' })
    expect(within(filters).getByRole('button', { name: 'Все' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveTextContent('Точка «Выбор врача и времени»')
    expect(options[0]).toHaveTextContent(
      'Барьеры: «Не понимаю, к какому врачу идти с моей жалобой»',
    )
    expect(options[0]).toHaveTextContent('допущение')
    expect(options[0]).toHaveTextContent('Агент · 29 ноября, 17:50')
    expect(screen.getByText('Выберите правку в списке')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('выбранная правка — в адресе: разбор «где — было — стало», кто и когда, подпись ответа', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    const { router } = renderApp(PAGE)
    await heading(2)

    await user.click(screen.getByRole('option', { name: /Дозвон в клинику/ }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Правка 32' })).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ panel: 32 })
    expect(screen.getByRole('option', { name: /Дозвон в клинику/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    const table = screen.getByRole('table')
    const row = within(table).getByRole('row', { name: /^Точка «Дозвон в клинику»/ })
    expect(within(row).getByRole('deletion')).toHaveTextContent('удалено: звонок')
    expect(within(row).getByRole('insertion')).toHaveTextContent('добавлено: обратный звонок')
    expect(within(table).getByRole('link', { name: 'Открыть на карте' })).toHaveAttribute(
      'href',
      '/projects/clinic/maps/zapis-k-vrachu/elements/point-3',
    )
    expect(screen.getByText(/^Подтверждаете как/)).toBeInTheDocument()
  })

  it('стрелки ходят по строкам и открывают разбор, Esc снимает выбор', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    const { router } = renderApp(`${PAGE}?panel=31`)
    await heading(2)

    await user.click(screen.getByRole('option', { name: /Выбор врача и времени/ }))
    await user.keyboard('{ArrowDown}')
    expect(await screen.findByRole('heading', { level: 2, name: 'Правка 32' })).toBeInTheDocument()
    expect(router.state.location.search).toEqual({ panel: 32 })
    const next = screen.getByRole('option', { name: /Дозвон в клинику/ })
    await waitFor(() => expect(next).toHaveFocus())

    await user.keyboard('{Escape}')
    expect(await screen.findByText('Выберите правку в списке')).toBeInTheDocument()
    expect(router.state.location.search).toEqual({})
  })

  it('«Подтвердить» — ответ правкой разбора, дальше выбрана следующая правка', async () => {
    const user = userEvent.setup()
    const asked: unknown[] = []
    listed([ASSUMED, SECOND])
    server.use(
      http.post(DECIDE, async ({ params, request }) => {
        const body: unknown = await request.json()
        asked.push({ n: params.n, body })
        return decided(31, 'подтверждено')
      }),
    )
    const { router } = renderApp(`${PAGE}?panel=31`)
    await heading(2)

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Правка 32' })).toBeInTheDocument()
    const id: unknown = expect.any(String)
    const body: unknown = expect.objectContaining({ decision: 'confirm', request_id: id })
    expect(asked).toEqual([{ n: '31', body }])
    expect(router.state.location.search).toEqual({ panel: 32 })
    expect(screen.queryByText('Правка отклонена')).not.toBeInTheDocument()
  })

  it('«Отклонить» — уведомление «Правка отклонена» с «Отменить»: отмена уходит на ответ, правка снова выбрана', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    server.use(http.post(DECIDE, () => decided(31, 'отклонено')))
    const asked = undone()
    const { router } = renderApp(`${PAGE}?panel=31`)
    await heading(2)

    await user.click(screen.getByRole('button', { name: 'Отклонить' }))
    expect(await screen.findByText('Правка отклонена')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 32 }))

    await user.click(screen.getByRole('button', { name: 'Отменить' }))

    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 31 }))
    expect(asked).toEqual([undoOf(50)])
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Выбор врача и времени/ })).toHaveFocus(),
    )
    expect(screen.queryByText('Правка отклонена')).not.toBeInTheDocument()
  })

  it('уведомление прежнего ответа после нового ответа не отменяет: отменяют последний', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    server.use(http.post(DECIDE, ({ params }) => decided(Number(params.n), 'отклонено')))
    const asked = undone()
    renderApp(`${PAGE}?panel=31`)
    await heading(2)
    await user.click(screen.getByRole('button', { name: 'Отклонить' }))
    await screen.findByRole('heading', { level: 2, name: 'Правка 32' })
    await user.click(screen.getByRole('button', { name: 'Отклонить' }))
    const undos = () => screen.getAllByRole('button', { name: 'Отменить' })
    await waitFor(() => expect(undos()).toHaveLength(2))

    await user.click(undos().at(0) ?? document.body)
    expect(asked).toEqual([])
    await user.click(undos().at(0) ?? document.body)

    await waitFor(() => expect(asked).toEqual([undoOf(50)]))
  })

  it('«Отменить последний ответ» над списком: до ответа недоступна и говорит почему, после ответа отменяет его', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    server.use(http.post(DECIDE, () => decided(31, 'подтверждено')))
    const asked = undone()
    renderApp(`${PAGE}?panel=31`)
    await heading(2)
    const back = screen.getByRole('button', { name: 'Отменить последний ответ' })
    expect(back).toHaveAttribute('aria-disabled', 'true')
    expect(back).toHaveAttribute('data-tip', 'Сначала ответьте на правку')
    await user.click(back)
    expect(asked).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }))
    await waitFor(() => expect(back).not.toHaveAttribute('aria-disabled'))
    expect(back).toHaveAttribute('data-tip', 'Отменить последний ответ')
    await user.click(back)

    await waitFor(() => expect(asked).toEqual([undoOf(50)]))
    await waitFor(() => expect(back).toHaveAttribute('aria-disabled', 'true'))
  })

  it('Ctrl+Z отменяет последний ответ; без ответа и в поле ввода клавиша ничего не отменяет', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    server.use(http.post(DECIDE, () => decided(31, 'подтверждено')))
    const asked = undone()
    const { router } = renderApp(`${PAGE}?panel=31`)
    await heading(2)
    await user.keyboard('{Control>}z{/Control}')
    expect(asked).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 32 }))
    await user.keyboard('{Shift>}{Control>}z{/Control}{/Shift}')
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    await user.keyboard('{Control>}z{/Control}')
    field.remove()
    expect(asked).toEqual([])
    await user.keyboard('{Control>}z{/Control}')

    await waitFor(() => expect(asked).toEqual([undoOf(50)]))
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 31 }))
  })

  it('ответили на последнюю правку — «Все правки разобраны», фокус на заголовке листа', async () => {
    const user = userEvent.setup()
    listed([ASSUMED])
    server.use(
      http.post(DECIDE, () => {
        listed([], { confirmed: 1 })
        return decided(31, 'подтверждено')
      }),
    )
    renderApp(`${PAGE}?panel=31`)
    await heading(1)

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }))

    expect(await screen.findByText('Все правки разобраны')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Неразобранные правки' })).toHaveFocus(),
    )
  })

  it('«Подтвердить и изменить» — подтверждение, потом место правки на карте', async () => {
    const user = userEvent.setup()
    listed([ASSUMED])
    server.use(http.post(DECIDE, () => decided(31, 'подтверждено')))
    const { router } = renderApp(`${PAGE}?panel=31`)
    await heading(1)

    await user.click(screen.getByRole('button', { name: 'Подтвердить и изменить' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        '/projects/clinic/maps/zapis-k-vrachu/elements/point-2',
      ),
    )
  })

  it.each([
    [
      'EXCHANGE_UNDO_UNAVAILABLE',
      'Ответ уже не отменить: отменить можно только последнюю свою правку',
    ],
    ['EXCHANGE_ELEMENT_CHANGED', 'Ответ уже не отменить: после него элементы правки изменили'],
  ])(
    'отмену ответа не приняли (%s) — уведомление с причиной, без действия; ответ остаётся',
    async (code, text) => {
      const user = userEvent.setup()
      listed([ASSUMED, SECOND])
      server.use(
        http.post(DECIDE, () => decided(31, 'отклонено')),
        http.post(LIST, () =>
          HttpResponse.json({ status: 409, title: 'Conflict', code }, { status: 409 }),
        ),
      )
      const { router } = renderApp(`${PAGE}?panel=31`)
      await heading(2)
      await user.click(screen.getByRole('button', { name: 'Отклонить' }))
      await waitFor(() => expect(router.state.location.search).toEqual({ panel: 32 }))

      await user.click(screen.getByRole('button', { name: 'Отменить' }))

      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Отменить' })).not.toBeInTheDocument()
      expect(router.state.location.search).toEqual({ panel: 32 })
    },
  )

  it('ответ не записан — правка в списке, над ним сообщение и «Повторить»', async () => {
    const user = userEvent.setup()
    let refused = true
    listed([ASSUMED])
    server.use(
      http.post(DECIDE, () => {
        if (!refused) return decided(31, 'подтверждено')
        refused = false
        return HttpResponse.json(
          { status: 409, title: 'Conflict', code: 'EXCHANGE_CHANGE_NOT_PENDING' },
          { status: 409 },
        )
      }),
    )
    renderApp(`${PAGE}?panel=31`)
    await heading(1)

    await user.click(screen.getByRole('button', { name: 'Подтвердить' }))

    // Строка записи в шапке тоже говорит об отказе — сообщение листа ищем на странице.
    const page = within(screen.getByRole('main'))
    const alert = await page.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Кабинет не записал ответ по правке: она осталась в списке, повторите',
    )
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(page.queryByRole('alert')).not.toBeInTheDocument()
    expect(await screen.findByText('Выберите правку в списке')).toBeInTheDocument()
  })

  it('столкновение — колонка справа: было, действующая и пришедшая; кнопок ответа в разборе нет', async () => {
    const user = userEvent.setup()
    listed([CLASH])
    server.use(http.post(DECIDE, () => decided(40, 'отклонено')))
    renderApp(`${PAGE}?panel=40`)
    await heading(1)

    const clash = screen.getByRole('complementary', { name: 'Две правки в одном месте' })
    expect(within(clash).getByText('Подтвердите одну правку: останется она')).toBeInTheDocument()
    expect(within(clash).getByText('Было')).toBeInTheDocument()
    expect(within(clash).getByText(/^МИС сети, второй администратор · Агент/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Подтвердить' })).not.toBeInTheDocument()

    const asked = undone()
    await user.click(within(clash).getByRole('button', { name: 'Подтвердить действующую' }))
    expect(
      await screen.findByText('Оставлена действующая, пришедшая отклонена'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Отменить' }))
    await waitFor(() => expect(asked).toEqual([undoOf(50)]))
  })

  it('отбор без правок — «Правок с таким статусом нет» и «Показать все правки»', async () => {
    const user = userEvent.setup()
    listed([], { pending: 2, assumed: 2 })
    const { router } = renderApp(`${PAGE}?filter=collisions`)
    await heading(2)

    expect(screen.getByText('Правок с таким статусом нет')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Показать все правки' }))
    expect(await screen.findByRole('button', { name: 'Все', pressed: true })).toBeInTheDocument()
    expect(router.state.location.search).toEqual({})
  })

  it('неразобранных нет — первый раз без правок, после разбора — итог и версия карты', async () => {
    listed([])
    const { unmount } = renderApp(PAGE)
    expect(await screen.findByText('Неразобранных правок нет')).toBeInTheDocument()
    unmount()

    listed([], { confirmed: 3 })
    renderApp(PAGE)
    expect(await screen.findByText('Все правки разобраны')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Версия карты' })).toHaveAttribute(
      'href',
      '/projects/clinic/maps/zapis-k-vrachu/version',
    )
  })

  it('проект в архиве — правки только читают: сообщение, кнопок ответа нет', async () => {
    setScenario('archived-deleted')
    listed([ASSUMED])
    renderApp(`${PAGE}?panel=31`)
    await heading(1)

    expect(screen.getByText(/^Проект в архиве, его можно только читать/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Подтвердить' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Отменить последний ответ' }),
    ).not.toBeInTheDocument()
  })

  it('без связи ответы не уходят: сообщение, кнопок ответа нет', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    listed([ASSUMED])
    renderApp(`${PAGE}?panel=31`)
    await heading(1)

    expect(
      screen.getByText('Без связи правки агента только читают: ответ по правке кабинет не запишет'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Подтвердить' })).not.toBeInTheDocument()
    online.mockRestore()
  })

  it('список не обновился — сообщение со временем и «Повторить»', async () => {
    listed([ASSUMED])
    const { queryClient } = renderApp(PAGE)
    await heading(1)

    server.use(http.get(LIST, () => new HttpResponse(null, { status: 503 })))
    await act(() => queryClient.refetchQueries({ queryKey: ['xpm-map', 'clinic'] }))

    expect(await screen.findByText(/^Кабинет не получает новые правки с /)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
  })

  it('элемента на карте уже нет — его имя из «было», ссылки на карту нет; правка карты целиком — по адресу', async () => {
    const user = userEvent.setup()
    journal([
      {
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/99',
            op: 'удаление',
            before: { name: 'Звонок в регистратуру' },
          },
        ],
      },
      { items: [{ ref: 'xpm:map:zapis-k-vrachu', op: 'изменение', before: '', after: 'Запись' }] },
    ])
    renderApp(PAGE)
    await heading(2)

    expect(screen.getByRole('option', { name: /^xpm:map:zapis-k-vrachu/ })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: /^Звонок в регистратуру/ }))

    const table = await screen.findByRole('table')
    expect(
      within(table).getByRole('rowheader', { name: 'Звонок в регистратуру' }),
    ).toBeInTheDocument()
    expect(within(table).getByRole('deletion')).toHaveTextContent('удалено: Звонок в регистратуру')
    expect(within(table).queryByRole('link', { name: 'Открыть на карте' })).not.toBeInTheDocument()
  })

  it('числа — словами, пустое — прочерком; правка человека — его подписью, сегодняшняя — словом, время без даты — как есть', async () => {
    const user = userEvent.setup()
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    journal([
      {
        by: 'Мария Иванова',
        at: `${today}T09:05:00+03:00`,
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/3',
            field: 'table',
            op: 'изменение',
            before: 2,
            after: 3,
          },
        ],
      },
      {
        at: '2026-11-29',
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/3',
            field: 'means',
            op: 'изменение',
            before: '',
            after: 'обратный звонок',
          },
        ],
      },
    ])
    renderApp(PAGE)
    await heading(2)

    const [first, second] = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(first).toHaveTextContent('Мария Иванова · сегодня, 09:05')
    expect(second).toHaveTextContent('Агент · 2026-11-29')

    await user.click(screen.getByRole('option', { name: /Мария Иванова/ }))
    const table = await screen.findByRole('table')
    expect(within(table).getByRole('deletion')).toHaveTextContent('2')
    expect(within(table).getByRole('insertion')).toHaveTextContent('3')

    await user.click(screen.getByRole('option', { name: /2026-11-29/ }))
    const row = within(await screen.findByRole('table')).getByRole('row', { name: /Дозвон/ })
    expect(within(row).getAllByRole('cell')[0]).toHaveTextContent('—')
  })

  it('Enter и пробел на строке открывают её разбор; без выбора стрелка встаёт на первую, прочие клавиши — мимо', async () => {
    listed([ASSUMED, SECOND])
    const { router } = renderApp(PAGE)
    await heading(2)
    const listbox = screen.getByRole('listbox')
    const first = screen.getByRole('option', { name: /Выбор врача и времени/ })
    const second = screen.getByRole('option', { name: /Дозвон в клинику/ })

    fireEvent.keyDown(listbox, { key: 'a' })
    expect(router.state.location.search).toEqual({})
    fireEvent.keyDown(listbox, { key: 'ArrowDown' })
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 31 }))

    fireEvent.keyDown(second, { key: 'Enter' })
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 32 }))
    fireEvent.keyDown(first, { key: ' ' })
    await waitFor(() => expect(router.state.location.search).toEqual({ panel: 31 }))
  })

  it('отбор — кнопками: «Допущения» — в адресе, «Все» снимает отбор', async () => {
    const user = userEvent.setup()
    listed([ASSUMED, SECOND])
    const { router } = renderApp(PAGE)
    await heading(2)

    await user.click(screen.getByRole('button', { name: 'Допущения' }))
    await waitFor(() => expect(router.state.location.search).toEqual({ filter: 'assumed' }))
    await user.click(await screen.findByRole('button', { name: 'Все' }))
    await waitFor(() => expect(router.state.location.search).toEqual({}))
  })

  it('столкновение: действующая — с её правкой, пустое «было» — прочерком; «Подтвердить пришедшую» — подтверждение', async () => {
    const user = userEvent.setup()
    const asked: unknown[] = []
    journal([
      {
        n: 40,
        state: 'столкновение',
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/4',
            field: 'means',
            op: 'изменение',
            before: [],
            after: ['второй администратор'],
            current: ['МИС сети'],
            change: { n: 9, by: 'Анна', at: '2026-11-29T16:00:00+03:00' },
          },
        ],
      },
    ])
    server.use(
      http.post(DECIDE, async ({ request }) => {
        asked.push(await request.json())
        return decided(40, 'подтверждено')
      }),
    )
    renderApp(`${PAGE}?panel=40`)
    await heading(1)

    const clash = screen.getByRole('complementary', { name: 'Две правки в одном месте' })
    expect(within(clash).getByText('—')).toBeInTheDocument()
    expect(within(clash).getByText('МИС сети · Анна, 29 ноября, 16:00')).toBeInTheDocument()
    await user.click(within(clash).getByRole('button', { name: 'Подтвердить пришедшую' }))
    const confirm: unknown = expect.objectContaining({ decision: 'confirm' })
    await waitFor(() => expect(asked).toEqual([confirm]))
  })

  it('список не обновился — «Повторить» перечитывает его, и сообщение уходит', async () => {
    const user = userEvent.setup()
    listed([ASSUMED])
    const { queryClient } = renderApp(PAGE)
    await heading(1)
    server.use(http.get(LIST, () => new HttpResponse(null, { status: 503 })))
    await act(() => queryClient.refetchQueries({ queryKey: ['xpm-map', 'clinic'] }))
    expect(await screen.findByText(/^Кабинет не получает новые правки с /)).toBeInTheDocument()

    listed([ASSUMED])
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() =>
      expect(screen.queryByText(/^Кабинет не получает новые правки с /)).not.toBeInTheDocument(),
    )
  })
})
