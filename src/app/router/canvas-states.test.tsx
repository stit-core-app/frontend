import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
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
const API = '/api/projects/:id/maps/zapis-k-vrachu'

// Две точки в дорожке пациента: карта раскладывается быстро.
const CONTENT = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Выбор' },
    { id: '2', type: 'point', lane: 'a', name: 'Запись' },
  ],
  links: [{ from: '1', to: '2', type: 'ток' }],
}

const STABLE =
  'Карта устойчивая, её можно только читать и комментировать. Чтобы изменить её, верните карту в работу'
const OFFLINE =
  'Без связи карта только для чтения: правки не записываются, а введённое остаётся в поле до повтора'
const FILES =
  'Файлы в стратегии изменили в обход кабинета. Перенести изменения или перезаписать файлы можно на листе версии'
const LOCKED = 'Чтобы изменить это место, сначала подтвердите или отклоните правку агента'
const LOCKED_PANEL = 'Чтобы изменить это поле, сначала подтвердите или отклоните правку агента'

const setMap = (data: Record<string, unknown>) =>
  db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data })

// Холст — ленивый модуль: прогрев один раз на файл, чтобы первый тест не платил за загрузку.
beforeAll(async () => {
  await import('@/pages/_cabinet.projects.$project.maps.$map._canvas.lazy')
})

beforeEach(() => {
  setMap({ content: JSON.stringify(CONTENT) })
})

afterEach(() => {
  onlineManager.setOnline(true)
})

async function open(path = CLINIC) {
  const user = userEvent.setup()
  const view = renderApp(path)
  // Под нагрузкой первый переход с панелью элемента дольше секунды.
  await screen.findByRole('region', { name: 'Запись к врачу' }, { timeout: 5_000 })
  const again = () => view.queryClient.refetchQueries({ queryKey: ['xpm-map'] })
  return { ...view, user, refetch: () => act(again), start: () => act(() => void again()) }
}

const adding = () => screen.queryByRole('button', { name: 'Добавить' })
// Тексты строк состояния — их объявляют вежливо, role=status.
const statuses = () => screen.getAllByRole('status').map((status) => status.textContent)

describe('строки над холстом — доступ и файлы', () => {
  it('черновик в папке на запись: строк нет, карту правят', async () => {
    await open()

    expect(adding()).toBeInTheDocument()
    expect(screen.queryByText(/только читать|в обход кабинета|закрыты для записи/)).toBeNull()
  })

  it('устойчивая — читать и комментировать, ссылка на версию; правки нет', async () => {
    setMap({ status: 'stable' })
    const { container } = await open()

    expect(statuses()).toContainEqual(expect.stringContaining(STABLE))
    // Ссылка на версию — в строке над холстом и у таблички под картой.
    const line = screen
      .getAllByRole('status')
      .flatMap((status) => within(status).queryAllByRole('link', { name: 'Версия карты' }))
    expect(line).toHaveLength(1)
    expect(line[0]).toHaveAttribute('href', `${CLINIC}/version`)
    expect(screen.getAllByRole('link', { name: 'Версия карты' })).toHaveLength(2)
    expect(adding()).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('папка только для чтения — карта-пример', async () => {
    setMap({ readOnly: true })
    await open()

    expect(screen.getByText('Это карта-пример, её можно только читать')).toBeInTheDocument()
    expect(screen.queryByText(STABLE)).toBeNull()
    expect(adding()).not.toBeInTheDocument()
  })

  it('проект в архиве — только читать, даже черновик', async () => {
    db.project.update({ where: { org: { equals: 'clinic' } }, data: { state: 'archived' } })
    await open()

    expect(
      screen.getByText(
        'Проект в архиве, его можно только читать. Вернуть из архива можно в списке проектов',
      ),
    ).toBeInTheDocument()
    expect(adding()).not.toBeInTheDocument()
  })

  it.each(['changed', 'missing'])(
    'файлы карты %s — изменены в обход кабинета: строка и путь к версии, правка есть',
    async (sync) => {
      const { data } = mapResponse(CONTENT)
      server.use(
        http.get(API, () =>
          HttpResponse.json({ data: { ...data, folder: { access: 'editable', sync } } }),
        ),
      )
      const { container } = await open()

      expect(screen.getByText(FILES)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Открыть версию' })).toHaveAttribute(
        'href',
        `${CLINIC}/version`,
      )
      expect(adding()).toBeInTheDocument()
      await expectNoA11yViolations(container)
    },
  )

  it('папка закрыта для записи — правки сохранятся в кабинете, карту правят', async () => {
    setMap({ filesWrite: 'closed' })
    await open()

    expect(
      screen.getByText(
        'Файлы проекта закрыты для записи: правки сохранятся в кабинете и попадут в файлы, когда вы разрешите ему запись',
      ),
    ).toBeVisible()
    expect(screen.queryByText(/^Файлов проекта нет/)).toBeNull()
    expect(adding()).toBeInTheDocument()
  })

  it('файлов на этом устройстве нет — строка и только просмотр', async () => {
    setMap({ filesWrite: 'unavailable' })
    const { container } = await open()

    expect(
      screen.getByText(
        'Файлов проекта нет на этом устройстве: карту можно только смотреть. Чтобы править её, верните файлы на место или подключите проект заново',
      ),
    ).toBeVisible()
    expect(screen.queryByText(/^Файлы проекта закрыты/)).toBeNull()
    expect(adding()).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})

describe('связь и обновление', () => {
  it('браузер без сети — только чтение и время карты; сеть вернулась — правка снова есть', async () => {
    const { container } = await open()

    act(() => onlineManager.setOnline(false))
    expect(screen.getByText(OFFLINE)).toBeInTheDocument()
    expect(
      screen.getByText(/^Карта показана на \d\d:\d\d: новых правок агента без связи не видно$/),
    ).toBeInTheDocument()
    expect(adding()).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    act(() => onlineManager.setOnline(true))
    expect(screen.queryByText(OFFLINE)).toBeNull()
    expect(adding()).toBeInTheDocument()
  })

  it('сервер не ответил на опрос — без связи; ответил — снова на связи', async () => {
    const { refetch } = await open()

    server.use(http.get(API, () => HttpResponse.error(), { once: true }))
    await refetch()
    expect(await screen.findByText(OFFLINE)).toBeInTheDocument()
    expect(screen.queryByText(/^Кабинет не получает новые правки/)).toBeNull()

    await refetch()
    await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull())
  })

  it('сервер отвечает ошибкой — баннер со временем и «Повторить»; правка остаётся', async () => {
    const { user, refetch, container } = await open()

    server.use(http.get(API, () => new HttpResponse(null, { status: 500 }), { once: true }))
    await refetch()
    expect(
      await screen.findByText(
        /^Кабинет не получает новые правки с \d\d:\d\d: данные могли устареть$/,
      ),
    ).toBeInTheDocument()
    expect(statuses()).toContainEqual(expect.stringMatching(/^Кабинет не получает новые правки/))
    expect(adding()).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(screen.queryByText(/^Кабинет не получает новые правки/)).toBeNull())
  })

  it('без связи баннера об ошибке сервера нет: строка «без связи» говорит за обоих', async () => {
    const { refetch } = await open()

    server.use(http.get(API, () => new HttpResponse(null, { status: 500 }), { once: true }))
    await refetch()
    expect(await screen.findByText(/^Кабинет не получает новые правки/)).toBeInTheDocument()

    act(() => onlineManager.setOnline(false))
    expect(screen.getByText(OFFLINE)).toBeInTheDocument()
    expect(screen.queryByText(/^Кабинет не получает новые правки/)).toBeNull()
  })

  it('карту берут дольше мгновения — «Карта обновляется» поверх холста', async () => {
    const { start } = await open()
    const reply = Promise.withResolvers<void>()
    server.use(http.get(API, () => reply.promise.then(() => undefined), { once: true }))

    start()
    expect(await screen.findByText('Карта обновляется', {}, { timeout: 2_000 })).toHaveAttribute(
      'role',
      'status',
    )

    reply.resolve()
    await waitFor(() => expect(screen.queryByText('Карта обновляется')).toBeNull())
  })
})

describe('элементы неразобранной правки агента', () => {
  const panel = () => within(screen.getByRole('complementary', { name: 'Элемент карты' }))
  const ELEMENTS = [
    [
      'дорожка',
      'xpm:lane:zapis-k-vrachu/a',
      'lane-a',
      () => panel().queryByRole('textbox', { name: 'Роль' }),
    ],
    [
      'линия — правка карты целиком',
      'xpm:map:zapis-k-vrachu',
      'link-1>2',
      () => panel().queryByRole('button', { name: 'Ещё' }),
    ],
  ] as const

  it.each(ELEMENTS)(
    '%s под правкой агента — панель только читает',
    async (_, ref, element, control) => {
      setMap({ locked: [ref] })
      await open(`${CLINIC}/elements/${element}`)

      expect(control()).toBeNull()
      expect(panel().getByText(LOCKED_PANEL)).toBeInTheDocument()
      expect(panel().getByRole('link', { name: 'Открыть правку' })).toHaveAttribute(
        'href',
        `${CLINIC}/changes`,
      )
      expect(adding()).toBeInTheDocument()
    },
  )

  it.each(ELEMENTS)(
    '%s, когда правка агента держит другое место, — правится',
    async (_, __, element, control) => {
      setMap({ locked: ['xpm:point:zapis-k-vrachu/2'] })
      await open(`${CLINIC}/elements/${element}`)

      expect(control()).toBeInTheDocument()
      expect(panel().queryByText(LOCKED_PANEL)).toBeNull()
    },
  )

  it('у запертого знака — причина и «Открыть правку», панель только читает; соседний правится', async () => {
    setMap({ locked: ['xpm:point:zapis-k-vrachu/1'] })
    const { user, container } = await open(`${CLINIC}/elements/point-1`)

    expect(await screen.findByText(LOCKED)).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('link', { name: 'Открыть правку' })
        .map((link) => link.getAttribute('href')),
    ).toEqual([`${CLINIC}/changes`, `${CLINIC}/changes`])
    expect(panel().getByText(LOCKED_PANEL)).toBeInTheDocument()
    expect(panel().queryByRole('textbox', { name: 'Имя точки' })).toBeNull()
    expect(adding()).toBeInTheDocument()
    await expectNoA11yViolations(container)

    const canvas = within(screen.getByRole('region', { name: 'Запись к врачу' }))
    await user.click(canvas.getByRole('button', { name: 'Точка «Запись»' }))
    expect(await panel().findByRole('textbox', { name: 'Имя точки' })).toBeInTheDocument()
    expect(screen.queryByText(LOCKED)).toBeNull()
    expect(screen.queryByText(LOCKED_PANEL)).toBeNull()
  })
})
