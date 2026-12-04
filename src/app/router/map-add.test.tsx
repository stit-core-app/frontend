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

// Две точки по току в дорожке пациента; дорожка клиники пуста.
const CONTENT = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'a', name: 'Пациент', kind: 'актор' },
    { id: 'b', name: 'Клиника', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Выбор' },
    { id: '2', type: 'point', lane: 'a', name: 'Запись' },
  ],
  links: [{ from: '1', to: '2', type: 'ток' }],
}

const clinicMap = () => db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
// Номера узлов карты, которую записал сервер.
const written = () =>
  z
    .object({ nodes: z.array(z.object({ id: z.string() })) })
    .parse(JSON.parse(clinicMap()?.content ?? ''))
    .nodes.map(({ id }) => id)

beforeEach(() => {
  db.map.update({
    where: { map: { equals: 'zapis-k-vrachu' } },
    data: { content: JSON.stringify(CONTENT) },
  })
})

afterEach(() => act(() => useSaveStatus.getState().setStatus({ kind: 'idle' })))

async function open(path = CLINIC) {
  const user = userEvent.setup()
  const { router, container } = renderApp(path)
  await screen.findByRole('region', { name: 'Запись к врачу' })
  return { user, container, path: () => decodeURI(router.state.location.pathname) }
}

const canvas = () => within(screen.getByRole('region', { name: 'Запись к врачу' }))
const header = () => within(screen.getByRole('banner'))
// Отказ сервера на правку; times — сколько запросов его получат, дальше правки пишет мок.
const refuse = (status: number, code: string, detail = 'Причина.', times = Infinity) => {
  let left = times
  server.use(
    http.post(CHANGES, () => {
      if (left <= 0) return undefined
      left -= 1
      return HttpResponse.json({ status, title: 'Refused', code, detail }, { status })
    }),
  )
}

// Точка «Звонок» — с клавиатуры: меню, место у середины окна, Enter, имя и Enter.
async function addCall(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Добавить' }))
  await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
  await user.keyboard('{Enter}')
  await user.type(await screen.findByRole('textbox', { name: 'Имя точки' }), 'Звонок{Enter}')
}

describe('«Добавить» на холсте', () => {
  it('точка: выбор места, имя, запись — новый знак на карте и в фокусе, в шапке «Записано»', async () => {
    const { user, container } = await open()

    await user.click(screen.getByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Точка' }))
    const mode = 'Выберите место нового элемента: нажатием или стрелками и Enter'
    expect(screen.getByText(mode)).toHaveAttribute('role', 'status')
    expect(screen.getByRole('button', { name: mode })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Отмена' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.keyboard('{Enter}')
    expect(screen.queryByText(mode)).not.toBeInTheDocument()
    const field = await screen.findByRole('textbox', { name: 'Имя точки' })
    expect(field).toHaveFocus()
    await user.type(field, 'Звонок{Enter}')

    const sign = await canvas().findByRole('button', { name: 'Точка «Звонок»' })
    await waitFor(() => expect(sign).toHaveFocus())
    expect(await header().findByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
    expect(clinicMap()?.version).toBe(8)
  })

  it('триггер рядом с выбранной точкой: поле сразу, после записи триггер выбран — справа его панель', async () => {
    const { user, path } = await open(`${CLINIC}/elements/point-2`)

    await user.click(screen.getByRole('button', { name: 'Добавить' }))
    await user.click(screen.getByRole('menuitem', { name: 'Триггер' }))
    expect(screen.queryByText(/^Выберите место/)).not.toBeInTheDocument()
    await user.type(
      await screen.findByRole('textbox', { name: 'Вопрос триггера' }),
      'Есть время?{Enter}',
    )

    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/trigger-Т1`))
    expect(canvas().getByRole('button', { name: 'Триггер «Есть время?»' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it('Esc и «Отмена» выходят из выбора места: фокус — снова на «Добавить», правки нет', async () => {
    const posted = vi.fn()
    server.use(
      http.post(CHANGES, () => {
        posted()
        return HttpResponse.error()
      }),
    )
    const { user } = await open()
    const add = screen.getByRole('button', { name: 'Добавить' })

    await user.click(add)
    await user.click(screen.getByRole('menuitem', { name: 'Событие' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByText(/^Выберите место/)).not.toBeInTheDocument()
    expect(add).toHaveFocus()

    await user.click(add)
    await user.click(screen.getByRole('menuitem', { name: 'Событие' }))
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(screen.queryByText(/^Выберите место/)).not.toBeInTheDocument()
    expect(add).toHaveFocus()

    await user.click(add)
    await user.click(screen.getByRole('menuitem', { name: 'Событие' }))
    await user.keyboard('{Enter}')
    await user.type(await screen.findByRole('textbox', { name: 'Что произошло' }), 'Звонок{Escape}')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(add).toHaveFocus()
    expect(posted).not.toHaveBeenCalled()
  })

  it.each([
    [
      'только для чтения по описи',
      '/projects/stit-core/maps/kak-rabotat',
      'Как работать со stit-core',
    ],
    ['устойчивая', '/projects/clinic/maps/zabor-biomateriala', 'Забор биоматериала'],
  ])('карта %s — «Добавить» нет', async (_, path, name) => {
    // Только чтение даёт лишь опись встроенного проекта; у «stit-core» её карта правимая — здесь закрыта нарочно.
    db.map.update({ where: { map: { equals: 'kak-rabotat' } }, data: { readOnly: true } })
    renderApp(path)

    expect(await screen.findByRole('region', { name })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Вся карта' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Добавить' })).not.toBeInTheDocument()
  })
})

describe('правка не записана — она остаётся на карте', () => {
  it('без ответа сервера: знак остаётся — «Не записано», сообщение и «Отменить правку»', async () => {
    server.use(http.post(CHANGES, () => HttpResponse.error()))
    const { user, container } = await open()

    await addCall(user)

    expect(
      await screen.findByText('Кабинет не записал правку, но она не пропала — повторите'),
    ).toBeInTheDocument()
    expect(screen.getByText('Не записано')).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
    expect(header().getByRole('alert')).toHaveTextContent('Правка не записана')
    // Пока правка не записана, новой не начинают.
    expect(screen.queryByRole('button', { name: 'Добавить' })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Отменить правку' }))

    await waitFor(() =>
      expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Не записано')).not.toBeInTheDocument()
    expect(header().queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Добавить' })).toBeInTheDocument()
    expect(written()).toEqual(['1', '2'])
  })

  it('«Повторить» записывает ту же правку: сообщение уходит, знак — на месте', async () => {
    server.use(http.post(CHANGES, () => HttpResponse.error(), { once: true }))
    const { user } = await open()

    await addCall(user)
    await user.click(await screen.findByRole('button', { name: 'Повторить' }))

    expect(await header().findByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
    expect(screen.queryByText('Не записано')).not.toBeInTheDocument()
    expect(canvas().getByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
  })

  it.each([
    [
      409,
      'EXCHANGE_ELEMENT_LOCKED',
      'Чтобы изменить это место, сначала подтвердите или отклоните правку агента',
      'Открыть правку',
    ],
    [
      409,
      'EXCHANGE_MAP_FILES_CHANGED',
      'Файлы в стратегии изменили в обход кабинета. Перенести изменения или перезаписать файлы можно на листе версии',
      'Открыть версию',
    ],
    [
      409,
      'EXCHANGE_MAP_STABLE',
      'Карта устойчивая, её можно только читать и комментировать. Чтобы изменить её, верните карту в работу',
      'Версия карты',
    ],
  ])('%i %s — у знака причина и ссылка «%s»', async (status, code, text, link) => {
    refuse(status, code)
    const { user } = await open()

    await addCall(user)

    expect(await screen.findByText(text)).toBeInTheDocument()
    // Ссылка — в сообщении у знака: «Версия карты» есть ещё и у таблички под картой.
    expect(
      screen
        .getAllByRole('alert')
        .flatMap((alert) => within(alert).queryAllByRole('link', { name: link })),
    ).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Отменить правку' })).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
  })

  it('файлы карты не по схемам слоя — к листу версии, повтор не поможет: только «Отменить правку»', async () => {
    refuse(422, 'EXCHANGE_INVALID_MAP_FILES')
    const { user } = await open()

    await addCall(user)

    expect(
      await screen.findByText(
        'Файлы в стратегии изменили в обход кабинета. Перенести изменения или перезаписать файлы можно на листе версии',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Открыть версию' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Отменить правку' })).toBeInTheDocument()
  })

  it.each([
    [
      422,
      'EXCHANGE_CHANGE_INVALID',
      'Правка не по виду действия: значение не той формы. Проверьте значение.',
      'Кабинет не записал правку: правка не по виду действия: значение не той формы. Она не пропала — исправьте и повторите',
    ],
    [
      409,
      'EXCHANGE_NO_SIGNATURE',
      'Причина.',
      'Кабинет не записал правку, но она не пропала — повторите',
    ],
    [
      503,
      'EXCHANGE_STRATEGY_UNAVAILABLE',
      'Причина.',
      'Кабинет не записал правку, но она не пропала — повторите',
    ],
    [
      404,
      'EXCHANGE_PROJECT_NOT_FOUND',
      'Причина.',
      'Кабинет не записал правку, но она не пропала — повторите',
    ],
  ])(
    '%i %s — у знака причина, «Повторить» и «Отменить правку»',
    async (status, code, detail, text) => {
      refuse(status, code, detail)
      const { user } = await open()

      await addCall(user)

      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Отменить правку' })).toBeInTheDocument()
    },
  )

  it('409 EXCHANGE_MAP_READ_ONLY — у знака слов нет и «Повторить» нет: правку только отменяют', async () => {
    refuse(409, 'EXCHANGE_MAP_READ_ONLY', 'Причина.')
    const { user } = await open()

    await addCall(user)

    expect(await screen.findByRole('button', { name: 'Отменить правку' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
    expect(screen.queryByText(/карта-пример/)).not.toBeInTheDocument()
  })

  it.each([
    [422, 'EXCHANGE_REFERENCE_BROKEN'],
    [404, 'EXCHANGE_ELEMENT_NOT_FOUND'],
  ])(
    '%i %s — того, на что ссылается правка, нет: «Обновить карту» снимает правку',
    async (status, code) => {
      refuse(status, code)
      const { user } = await open()

      await addCall(user)
      expect(
        await screen.findByText(
          'Пока вы правили, удалили то, на что ссылается правка, — её не записали. Обновите карту',
        ),
      ).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Обновить карту' }))

      await waitFor(() =>
        expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
      )
      expect(header().queryByRole('alert')).not.toBeInTheDocument()
    },
  )

  it('карту изменили, пока правка шла: кабинет сам обновляет карту и записывает правку', async () => {
    server.use(
      http.post(
        CHANGES,
        () =>
          HttpResponse.json(
            { status: 409, title: 'Refused', code: 'EXCHANGE_STALE_VERSION', detail: 'Причина.' },
            { status: 409 },
          ),
        { once: true },
      ),
    )
    const { user } = await open()

    await addCall(user)

    expect(await header().findByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
  })

  it.each([
    [
      'EXCHANGE_STALE_VERSION',
      'Карту изменили, пока вы правили. Правка не пропала — обновите карту и повторите',
    ],
    [
      'EXCHANGE_MAP_VIEW_STALE',
      'Карту перезагрузили из файлов, пока вы правили. Правка не пропала — обновите карту и повторите',
    ],
    [
      'EXCHANGE_ELEMENT_CHANGED',
      'Карту изменили, пока вы правили. Правка не пропала — обновите карту и повторите',
    ],
  ])(
    '%s и после обновления — у знака причина и «Обновить карту»; правка на карте',
    async (code, text) => {
      // Сам кабинет повторяет один раз: третий запрос мок записал бы.
      refuse(409, code, 'Причина.', 2)
      const { user } = await open()

      await addCall(user)

      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Обновить карту' })).toBeInTheDocument()
      expect(canvas().getByRole('button', { name: 'Точка «Звонок»' })).toBeInTheDocument()
    },
  )
})

describe('Ctrl+Z', () => {
  const region = () => screen.getByRole('region', { name: 'Запись к врачу' })

  it('отменяет записанную правку: новой точки нет, в шапке «Записано»', async () => {
    const { user } = await open()
    await addCall(user)
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))

    await user.keyboard('{Control>}z{/Control}')

    await waitFor(() => expect(written()).toEqual(['1', '2']))
    await waitFor(() =>
      expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
    )
    expect(header().getByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
  })

  it.each([
    ['Ctrl+Я в русской раскладке', { key: 'я', ctrlKey: true }],
    ['Cmd+Z на Mac', { key: 'z', metaKey: true }],
  ])('%s — тоже отмена: клавиша по коду', async (_, keys) => {
    const { user } = await open()
    await addCall(user)
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))

    expect(fireEvent.keyDown(region(), { code: 'KeyZ', ...keys })).toBe(false)

    await waitFor(() => expect(written()).toEqual(['1', '2']))
  })

  it.each([
    ['Ctrl+Shift+Z', { shiftKey: true }],
    ['Ctrl+Alt+Z', { altKey: true }],
  ])('%s — не отмена', async (_, keys) => {
    await open()

    expect(fireEvent.keyDown(region(), { key: 'z', code: 'KeyZ', ctrlKey: true, ...keys })).toBe(
      true,
    )
  })

  it('правку уже не отменить — уведомление, в шапке «Записано»', async () => {
    const { user } = await open()
    await addCall(user)
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
    refuse(409, 'EXCHANGE_UNDO_UNAVAILABLE')

    await user.keyboard('{Control>}z{/Control}')

    expect(
      await screen.findByText('Правку уже не отменить: после неё карту изменили'),
    ).toBeInTheDocument()
    expect(header().getByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
    expect(written()).toEqual(['1', '2', '3'])
  })

  it.each([
    [409, 'EXCHANGE_STALE_VERSION', 'Кабинет не отменил правку: карту успели изменить — повторите'],
    [
      409,
      'EXCHANGE_MAP_VIEW_STALE',
      'Кабинет не отменил правку: карту перезагрузили из файлов — повторите',
    ],
    [500, 'INTERNAL', 'Кабинет не отменил правку — повторите'],
  ])(
    'отмену не записали (%i %s) — уведомление, в шапке «Записано»; «Повторить» отменяет снова',
    async (status, code, text) => {
      const { user } = await open()
      await addCall(user)
      await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
      refuse(status, code, 'Причина.', 1)

      await user.keyboard('{Control>}z{/Control}')

      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(header().getByText(/^Записано в \d\d:\d\d$/)).toBeInTheDocument()
      expect(written()).toEqual(['1', '2', '3'])

      await user.click(screen.getByRole('button', { name: 'Повторить' }))

      await waitFor(() => expect(written()).toEqual(['1', '2']))
    },
  )

  it('после отказа отмены теряться нечему: уход с карты — без вопроса', async () => {
    const { user, path } = await open()
    await addCall(user)
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
    refuse(409, 'EXCHANGE_STALE_VERSION', 'Причина.', 1)
    await user.keyboard('{Control>}z{/Control}')
    await screen.findByText('Кабинет не отменил правку: карту успели изменить — повторите')

    const sections = within(screen.getByRole('navigation', { name: 'Разделы' }))
    await user.click(sections.getByRole('link', { name: 'Помощь' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
    expect(path()).toBe('/learning')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('незаписанную правку Ctrl+Z снимает, как «Отменить правку»', async () => {
    server.use(http.post(CHANGES, () => HttpResponse.error()))
    const { user } = await open()
    await addCall(user)
    expect(await screen.findByText('Не записано')).toBeInTheDocument()

    await user.keyboard('{Control>}z{/Control}')

    await waitFor(() =>
      expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
    )
    expect(header().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('в поле ввода Ctrl+Z — у поля', async () => {
    await open()
    const field = document.createElement('input')
    document.body.append(field)

    expect(fireEvent.keyDown(field, { key: 'z', code: 'KeyZ', ctrlKey: true })).toBe(true)

    field.remove()
  })
})

describe('«Отменить» на островке', () => {
  const undo = () =>
    within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('button', {
      name: 'Отменить',
    })

  it('в группе правки за «Добавить»: отменять нечего — недоступна; после правки отменяет её, как Ctrl+Z', async () => {
    const { user, container } = await open()
    const edit = within(screen.getAllByRole('group')[0] as HTMLElement).getAllByRole('button')
    expect(edit.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Добавить',
      'Отменить',
    ])
    expect(undo()).toHaveAttribute('aria-disabled', 'true')
    expect(undo()).toHaveAttribute('data-tip', 'Отменить')
    expect(undo()).toHaveAttribute('aria-keyshortcuts', 'Control+Z Meta+Z')
    await user.click(undo())
    expect(written()).toEqual(['1', '2'])

    await addCall(user)
    await waitFor(() => expect(written()).toEqual(['1', '2', '3']))
    expect(undo()).not.toHaveAttribute('aria-disabled')
    expect(undo()).toHaveAttribute('data-tip', 'Отменить (Ctrl+Z)')
    await expectNoA11yViolations(container)

    await user.click(undo())
    await waitFor(() => expect(written()).toEqual(['1', '2']))
    await waitFor(() =>
      expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
    )
  })

  it('незаписанную правку снимает, как «Отменить правку»; «Добавить» до тех пор нет', async () => {
    server.use(http.post(CHANGES, () => HttpResponse.error()))
    const { user } = await open()
    await addCall(user)
    expect(await screen.findByText('Не записано')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Добавить' })).not.toBeInTheDocument()

    await user.click(undo())

    await waitFor(() =>
      expect(canvas().queryByRole('button', { name: 'Точка «Звонок»' })).not.toBeInTheDocument(),
    )
    expect(header().queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Добавить' })).toBeInTheDocument()
  })
})
