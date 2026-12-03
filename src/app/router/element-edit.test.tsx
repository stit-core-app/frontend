import { act, screen, waitFor, within } from '@testing-library/react'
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
  it('имя — полем в шапке: Enter пишет, знак на карте с новым именем; пустое не пишется — что сделать', async () => {
    const { user, container } = await open('point-1')
    const name = panel().getByRole('textbox', { name: 'Имя точки' })
    expect(name).toHaveValue('Выбор')
    expect(panel().getByRole('heading', { level: 2, name: 'Выбор, 1' })).toBeInTheDocument()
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
    expect(await canvas().findByRole('button', { name: 'Выбор врача, 1' })).toBeInTheDocument()
    expect(panel().getByRole('heading', { level: 2, name: 'Выбор врача, 1' })).toBeInTheDocument()
  })

  it('свойство — полем: пустое снимает поле; «Не заполнено» открывает его, ушли ни с чем — снова плашка', async () => {
    const { user } = await open('point-2')
    const note = props().getByRole('textbox', { name: 'Уточнение' })
    expect(note).toHaveValue('по телефону')
    expect(props().queryByText('Не заполнено')).not.toBeInTheDocument()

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
    expect(chips()).toEqual(['Когда бывает', 'Уточнение'])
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
    expect(canvas().queryByRole('button', { name: 'Запись, 2' })).not.toBeInTheDocument()
    expect(await screen.findByText('Точка удалена')).toBeVisible()

    await user.click(toast('Точка удалена').getByRole('button', { name: 'Отменить' }))
    await waitFor(() => expect(nodeIds()).toEqual(['1', 'С1', '2']))
    expect(written().links).toEqual(CONTENT.links)
    expect(await canvas().findByRole('button', { name: 'Запись, 2' })).toBeInTheDocument()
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

    await user.click(canvas().getByRole('button', { name: 'Выбор, 1' }))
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
    expect(canvas().queryByRole('button', { name: 'Запись, 2' })).not.toBeInTheDocument()
    expect(nodeIds()).toEqual(['1', '2', 'С1'])

    await user.keyboard('{Control>}z{/Control}')
    expect(await canvas().findByRole('button', { name: 'Запись, 2' })).toBeInTheDocument()
  })

  it('устойчивую карту только читают: имя и свойства текстом, «Ещё» и «Не заполнено» нет', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { status: 'stable' },
    })
    const { user, path } = await open('point-2')

    expect(panel().getByRole('heading', { level: 2, name: 'Запись, 2' })).toBeVisible()
    expect(panel().queryByRole('textbox')).not.toBeInTheDocument()
    expect(panel().queryByRole('button', { name: 'Ещё' })).not.toBeInTheDocument()
    expect(props().getByText('по телефону')).toBeVisible()

    await user.keyboard('{Delete}')
    expect(path()).toBe(`${CLINIC}/elements/point-2`)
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
    expect(canvas().getByRole('button', { name: 'Сигнал МИС, С1' })).toHaveFocus()
    await expectNoA11yViolations(container)

    // В узел 2 уже ведёт линия из 1 — это другая линия.
    await user.click(canvas().getByRole('button', { name: 'Запись, 2' }))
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

    await user.click(canvas().getByRole('button', { name: 'Выбор, 1' }))
    expect(screen.getByText(CONNECT)).toBeInTheDocument()
    await user.click(canvas().getByRole('button', { name: 'Запись, 2' }))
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
