import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, setupSmallMap } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

const MAP = '/projects/clinic/maps/zapis-k-vrachu'

// Карта в ответе listMaps: черновик «как есть», открыт на запись, без правок.
const LISTED = {
  map: 'x',
  name: 'X',
  ref: 'xpm:map:x',
  status: 'draft',
  modality: 'как есть',
  version: 1,
  folder: { access: 'editable', sync: 'ok' },
  pending_count: 0,
}

// Проект в ответе listProjects: заказчика, в работе.
const VIEW = {
  id: 'id-apteka',
  org: 'apteka',
  name: 'Аптека',
  origin: 'connected',
  state: 'active',
  strategy: 'apteka/strategy',
  version: 1,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}
const BUILTIN = {
  ...VIEW,
  id: 'id-stit-core',
  org: 'stit-core',
  name: 'stit-core',
  origin: 'builtin',
}
const listed = (data: unknown[]) =>
  http.get('/api/projects', () =>
    HttpResponse.json({ data, page: 1, size: 100, total: data.length }),
  )

// Перечень карт проекта из count карточек с разными именами, остальное — как у LISTED.
const MAP_NAMES = [
  'Запись к врачу',
  'Дозвон в клинику',
  'Забор биоматериала',
  'Приём у врача',
  'Оплата приёма',
  'Выдача результатов',
  'Повторный приём',
]
const mapsListed = (count: number) =>
  http.get('/api/projects/:id/maps', () =>
    HttpResponse.json({
      data: MAP_NAMES.slice(0, count).map((name, i) => ({ ...LISTED, map: `m${i}`, name })),
      page: 1,
      size: 100,
      total: count,
    }),
  )

async function signIn() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Почта'), 'me@example.com')
  await user.type(screen.getByLabelText('Пароль'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Войти' }))
}

// Выделенные пункты левой панели.
function currentSections() {
  const nav = within(screen.getByRole('navigation', { name: 'Разделы' }))
  return nav
    .queryAllByRole('link', { current: 'page' })
    .map((link) => link.getAttribute('aria-label'))
}

describe('охрана маршрутов', () => {
  it.each(['/projects/clinic', MAP])(
    'гость на %s уходит на /login, без захода на другие экраны',
    async (path) => {
      setScenario('populated', { signedIn: false })

      const { router } = renderApp(path)
      const visited: string[] = []
      router.history.subscribe(({ location }) => visited.push(location.pathname))

      expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
      expect(visited).toEqual(['/login'])
    },
  )

  it('вошедший на /login уходит к проектам', async () => {
    const { router } = renderApp('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Проекты' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('гость видит форму входа на /login', async () => {
    setScenario('populated', { signedIn: false })

    const { router } = renderApp('/login')

    expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it.each([
    ['/learning', 'База знаний'],
    [`${MAP}/files?tab=a`, 'Файлы карты «Запись к врачу»'],
    ['/net-takogo-adresa', 'Страница не найдена'],
  ])('гость на %s входит и попадает туда, куда шёл', async (path, heading) => {
    setScenario('populated', { signedIn: false })

    const { router } = renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: path })

    await signIn()
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(router.state.location.href).toBe(path)
  })
})

describe('экраны кабинета', () => {
  it.each([
    ['/', 'Проекты', []],
    ['/learning', 'База знаний', ['Помощь']],
    ['/projects/clinic', 'Карты проекта «Сеть клиник»', ['Карта']],
    [`${MAP}/changes`, 'Неразобранные правки: 2', ['Карта']],
    [`${MAP}/version`, 'Версия карты «Запись к врачу»', ['Карта']],
    [`${MAP}/files`, 'Файлы карты «Запись к врачу»', ['Файлы']],
    [`${MAP}/preps/pervaya`, 'Подготовка к встрече', ['Файлы']],
    ['/net-takogo-adresa', 'Страница не найдена', []],
  ])('%s — «%s», выделенный раздел: %j', async (path, heading, sections) => {
    const { container } = renderApp(path)

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(currentSections()).toEqual(sections)
    await expectNoA11yViolations(container)
  })

  it.each([MAP, `${MAP}/elements/point-3`])(
    '%s — открытая карта, выделена «Карта»',
    async (path) => {
      const { container } = renderApp(path)

      expect(await screen.findByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
      expect(
        screen.getByRole('heading', { level: 1, name: 'Карта «Запись к врачу»' }),
      ).toBeInTheDocument()
      expect(currentSections()).toEqual(['Карта'])
      await expectNoA11yViolations(container)
    },
  )

  it.each([
    '/projects/net-takogo',
    '/projects/net-takogo/maps/zapis-k-vrachu',
    '/projects/clinic/maps/kak-rabotat',
    '/projects/clinic/maps/net-takoj/files',
  ])(
    '%s — такого на сервере нет: «не найдено» внутри оболочки, выход — к проектам',
    async (path) => {
      renderApp(path)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Страница не найдена' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'К проектам' })).toHaveAttribute('href', '/')
      expect(screen.getByRole('navigation', { name: 'Разделы' })).toBeInTheDocument()
    },
  )

  it('карты в пути дольше секунды — заголовок и заготовка со словом статуса; пришли — экран', async () => {
    const reply = Promise.withResolvers<void>()
    server.use(http.get('/api/projects/:id/maps', () => reply.promise.then(() => undefined)))
    const { container } = renderApp('/projects/clinic')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта' }, { timeout: 3000 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Карты открываются')
    await expectNoA11yViolations(container)

    reply.resolve()
    expect(
      await screen.findByRole(
        'heading',
        { level: 1, name: 'Карты проекта «Сеть клиник»' },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Карты открываются')).not.toBeInTheDocument()
  })

  it.each([
    ['/', 'Проекты', 'Проекты открываются'],
    ['/projects/clinic', 'Карты проекта', 'Карты открываются'],
  ])(
    'loading-initial, %s — заголовок экрана и заготовка со словом статуса',
    async (path, title, status) => {
      setScenario('loading-initial')
      const { container } = renderApp(path)

      expect(
        await screen.findByRole('heading', { level: 1, name: title }, { timeout: 3000 }),
      ).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent(status)
      await expectNoA11yViolations(container)
    },
  )

  it('проекты: встроенные первыми, за ними заказчики; в плитке имя и сведения, без служебного адреса; плитка открывает карты', async () => {
    db.project.create({
      id: 'id-apteka',
      org: 'apteka',
      name: 'Аптека',
      origin: 'connected',
      state: 'active',
    })
    const user = userEvent.setup()
    const { container } = renderApp('/')

    const row = await screen.findByRole('link', { name: 'Сеть клиник' })
    expect(row).toHaveAttribute('href', '/projects/clinic')
    const tile = (name: string) => within(screen.getByRole('article', { name }))
    // Сведения — через «·»: число карт, последняя правка, неразобранные правки; карт нет — так сказано на месте снимка.
    expect(
      tile('Сеть клиник').getByText(
        '3 карты · Последняя правка: 30 ноября · Неразобранные правки: 2',
      ),
    ).toBeInTheDocument()
    expect(tile('Сеть клиник').queryByText('clinic')).not.toBeInTheDocument()
    expect(tile('stit-core').getByText('1 карта')).toBeInTheDocument()
    expect(tile('Аптека').getByText('Карт пока нет')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('main'))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/projects/stit-core', '/projects/clinic', '/projects/apteka'])
    expect(screen.queryByText(/^Здесь появятся проекты заказчиков/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(row)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' }),
    ).toBeInTheDocument()
  })

  it('проектов больше страницы списка — показано и всего от одной базы, со встроенными', async () => {
    setScenario('overflow-many')
    renderApp('/')

    expect(await screen.findByText('Показано 100 из 120')).toBeInTheDocument()
    const rows = within(screen.getByRole('main')).getAllByRole('link')
    expect(rows).toHaveLength(100)
    expect(rows[0]).toHaveAccessibleName(/^stit-core/)
    expect(rows[1]).toHaveAccessibleName(/^Сеть клиник/)
  })

  it('проектов заказчиков нет — сказано, кто их подключает, и путь в базу знаний', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json({ data: null, page: 1, size: 100, total: 0 }),
      ),
    )
    const { container } = renderApp('/')

    expect(await screen.findByText(/^Здесь появятся проекты заказчиков/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'База знаний и тестовая карта' })).toHaveAttribute(
      'href',
      '/learning',
    )
    expect(screen.queryByRole('link', { name: /Сеть клиник/ })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('проектов заказчиков нет, есть встроенные — они в списке, и сказано, кто подключает заказчиков', async () => {
    const { container } = renderApp('/')

    expect(await screen.findByText(/^Здесь появятся проекты заказчиков/)).toBeInTheDocument()
    expect(
      within(screen.getByRole('main'))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/projects/stit-core', '/projects/clinic', '/learning'])
    await expectNoA11yViolations(container)
  })

  it('все проекты заказчиков в архиве — вкладки: в работе встроенные, архив — своей вкладкой', async () => {
    const user = userEvent.setup()
    server.use(listed([BUILTIN, { ...VIEW, state: 'archived' }]))
    const { container, router } = renderApp('/')

    expect(await screen.findByRole('tab', { name: 'В работе' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('tabpanel', { name: 'В работе' })).toContainElement(
      screen.getByRole('link', { name: /^stit-core/ }),
    )
    expect(screen.queryByRole('link', { name: /Аптека/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Здесь появятся проекты заказчиков/)).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('tab', { name: 'В архиве' }))
    expect(await screen.findByRole('link', { name: /^Аптека/ })).toHaveAttribute(
      'href',
      '/projects/apteka',
    )
    expect(screen.getByRole('tab', { name: 'В архиве' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('link', { name: /^stit-core/ })).not.toBeInTheDocument()
    expect(router.state.location.search).toEqual({ tab: 'archived' })
  })

  it('вкладка — в адресе: ?tab=archived открывает архив; архива нет — вкладок нет, открыт список в работе', async () => {
    server.use(listed([BUILTIN, { ...VIEW, state: 'archived' }]))
    const { unmount } = renderApp('/?tab=archived')

    expect(await screen.findByRole('link', { name: /^Аптека/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'В архиве' })).toHaveAttribute('aria-selected', 'true')
    unmount()

    server.use(listed([BUILTIN, VIEW]))
    renderApp('/?tab=archived')
    expect(await screen.findByRole('link', { name: /^Аптека/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^stit-core/ })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('плитка проекта: описание до двух строк — целиком в подсказке; сведения через «·»; без сведений — одно имя', async () => {
    const description = 'Карта процесса записи к врачу в сети клиник и её подготовка к встрече'
    server.use(
      listed([
        { ...BUILTIN, description, maps: 1, pending: 0 },
        { ...VIEW, description: '', maps: 0, pending: 0 },
        { ...VIEW, id: 'id-x', org: 'x', name: 'Икс' },
        {
          ...VIEW,
          id: 'id-y',
          org: 'y',
          name: 'Игрек',
          maps: 4,
          pending: 3,
          last_change: { at: '2026-12-02T09:00:00Z' },
        },
      ]),
    )
    renderApp('/')

    const builtin = within(await screen.findByRole('article', { name: 'stit-core' }))
    expect(builtin.getByText(description)).toHaveAttribute('data-tip', description)
    expect(builtin.getByText('1 карта')).toBeInTheDocument()
    // Меню архива — в плитке проекта заказчика: его пункт в разметке и у закрытого меню.
    expect(screen.getByRole('article', { name: 'Аптека' })).toHaveTextContent(
      /^АптекаАрхивироватьКарт пока нет$/,
    )
    expect(screen.getByRole('article', { name: 'Икс' })).toHaveTextContent(/^ИксАрхивировать$/)
    expect(
      within(screen.getByRole('article', { name: 'Игрек' })).getByText(
        '4 карты · Последняя правка: 2 декабря · Неразобранные правки: 3',
      ),
    ).toBeInTheDocument()
  })

  it('список проектов не пришёл — сообщение у места под заголовком; «Повторить» загружает список', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/projects', () =>
        broken ? HttpResponse.json(null, { status: 500 }) : undefined,
      ),
    )
    const { container } = renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^ОшибкаКабинет не открыл список проектов: сервис ответил ошибкойПовторить$/,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Проекты' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    broken = false
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('link', { name: /^Сеть клиник/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['/', 'Кабинет не открыл список проектов: сервис ответил ошибкой'],
    ['/projects/clinic', 'Кабинет не открыл карты проекта: сервис ответил ошибкой'],
  ])(
    'error-load, %s — сообщение экрана, а не «Сервис кабинета не отвечает»',
    async (path, text) => {
      setScenario('error-load')
      renderApp(path)

      expect(await screen.findByRole('alert')).toHaveTextContent(text)
      expect(screen.queryByText('Сервис кабинета не отвечает')).not.toBeInTheDocument()
    },
  )

  it('причину назвал сервер — в сообщении она, первой фразой и со строчной', async () => {
    server.use(
      http.get('/api/projects/:id/maps', () =>
        HttpResponse.json(
          {
            status: 503,
            title: 'Service Unavailable',
            code: 'STORE_DOWN',
            detail: 'Хранилище карт недоступно. Повторите позже.',
          },
          { status: 503 },
        ),
      ),
    )
    renderApp('/projects/clinic')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл карты проекта: хранилище карт недоступно',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent('Повторите позже')
  })

  it.each([
    ['связи нет', '/', () => HttpResponse.error()],
    [
      'экран без своего сообщения',
      '/projects/clinic/maps/zapis-k-vrachu',
      () => HttpResponse.json(null, { status: 500 }),
    ],
  ])('%s — экран «Сервис кабинета не отвечает»', async (_, path, reply) => {
    server.use(http.get('/api/projects', reply))
    renderApp(path)

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
    expect(screen.queryByText(/^Кабинет не открыл/)).not.toBeInTheDocument()
  })

  it('карты проекта: по названию; карточка ведёт на карту, в ней метки, цель, последняя правка и неразобранные правки', async () => {
    const { container } = renderApp('/projects/clinic')
    await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' })
    const card = (name: string) => within(screen.getByRole('article', { name }))

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Дозвон в клинику', 'Забор биоматериала', 'Запись к врачу'])
    expect(
      card('Дозвон в клинику').getByRole('link', { name: 'Дозвон в клинику' }),
    ).toHaveAttribute('href', '/projects/clinic/maps/dozvon-v-kliniku')
    // Метки: модальность у каждой карты, «Устойчивая» — только у устойчивой; у черновика метки статуса нет.
    expect(card('Дозвон в клинику').getByText('Как есть')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Дозвон в клинику' })).not.toHaveTextContent(
      /черновик/i,
    )
    expect(card('Дозвон в клинику').queryByText('Устойчивая')).not.toBeInTheDocument()
    expect(card('Забор биоматериала').getByText('Устойчивая')).toBeInTheDocument()
    // Цель — из паспорта карты одной строкой, целиком — в подсказке; цели нет — сказано об этом.
    const purpose =
      'Увидеть, где сеть теряет пациентов между желанием попасть к врачу и заключением на руках, и выбрать участки для переделки записи'
    expect(card('Запись к врачу').getByText(purpose)).toHaveAttribute('data-tip', purpose)
    expect(card('Дозвон в клинику').getByText('Цель картирования не записана')).toBeInTheDocument()
    expect(screen.queryByText('Только для чтения')).not.toBeInTheDocument()
    expect(card('Запись к врачу').getByText('Последняя правка: 30 ноября')).toBeInTheDocument()
    expect(
      card('Запись к врачу').getByRole('link', { name: 'Неразобранные правки: 2' }),
    ).toHaveAttribute('href', '/projects/clinic/maps/zapis-k-vrachu/changes')
    expect(card('Дозвон в клинику').queryByText(/Последняя правка/)).not.toBeInTheDocument()
    expect(
      card('Дозвон в клинику').queryByRole('link', { name: /Неразобранные правки/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Проект в архиве/)).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it.each([
    ['Забор биоматериала', 'Устойчивая', 'Устойчивую карту только читают и комментируют'],
    ['Дозвон в клинику', 'Как есть', 'Реальное положение дел и опыт'],
  ])('подсказка в карточке «%s» у «%s» — что это значит', async (name, word, tip) => {
    const user = userEvent.setup()
    renderApp('/projects/clinic')

    const card = await screen.findByRole('article', { name })
    await user.hover(within(card).getByText(word))
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
  })

  it('подсказки модальности «Как будет» и «Гибрид»; у карты только для чтения — метка с подсказкой', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('/api/projects/:id/maps', () =>
        HttpResponse.json({
          data: [
            { ...LISTED, map: 'a', name: 'Будущее', modality: 'как будет' },
            { ...LISTED, map: 'b', name: 'Смесь', modality: 'гибрид' },
            {
              ...LISTED,
              map: 'c',
              name: 'Пример',
              folder: {
                access: 'read-only',
                read_only_reason: 'встроенный проект кабинета',
                sync: 'ok',
              },
            },
          ],
          page: 1,
          size: 100,
          total: 3,
        }),
      ),
    )
    renderApp('/projects/clinic')
    await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' })

    for (const [name, word, tip] of [
      ['Будущее', 'Как будет', 'Целевая конфигурация процесса'],
      ['Смесь', 'Гибрид', 'Из «как есть» собирают «как будет»'],
      ['Пример', 'Только для чтения', 'Карту можно только смотреть: править её нельзя'],
    ] as const) {
      const target = within(screen.getByRole('article', { name })).getByText(word)
      await user.hover(target)
      expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
      await user.unhover(target)
    }
  })

  it('проект в архиве — над картами «К сведению» и путь к списку проектов', async () => {
    setScenario('archived-deleted')
    const { container } = renderApp('/projects/clinic')

    expect(
      await screen.findByText(
        'Проект в архиве, его можно только читать. Вернуть из архива можно в списке проектов',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('К сведению')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К проектам' })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('article')).toHaveLength(3)
    await expectNoA11yViolations(container)
  })

  it('карт больше страницы списка — сотня карточек и сказано, сколько из скольких', async () => {
    setScenario('overflow-many')
    renderApp('/projects/clinic')

    expect(await screen.findByText('Показано 100 из 150')).toBeInTheDocument()
    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(100)
    expect(cards[0]).toHaveAccessibleName('Дозвон в клинику')
  })

  it('карт шесть — поиска нет, все карточки видны сразу', async () => {
    server.use(mapsListed(6))
    renderApp('/projects/clinic')

    expect(await screen.findAllByRole('article')).toHaveLength(6)
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('поиск карт — когда их больше шести: по названию без учёта регистра; не нашлось — «Сбросить поиск» возвращает все', async () => {
    const user = userEvent.setup()
    server.use(mapsListed(7))
    const { container } = renderApp('/projects/clinic')
    const search = await screen.findByRole('searchbox', { name: 'Найти карту' })

    await user.type(search, 'ЗАП')
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Запись к врачу'])

    await user.clear(search)
    await user.type(search, 'хирург')
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.getByText('Карт с таким названием нет')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Сбросить поиск' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.getAllByRole('article')).toHaveLength(7)
  })

  it('карт в проекте нет — сказано, откуда они появятся', async () => {
    server.use(
      http.get('/api/projects/:id/maps', () =>
        HttpResponse.json({ data: null, page: 1, size: 100, total: 0 }),
      ),
    )
    renderApp('/projects/clinic')

    expect(await screen.findByText(/Здесь появятся карты процессов/)).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('карты проекта не пришли — сообщение у места под заголовком; «Повторить» загружает экран', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/projects', () =>
        broken ? HttpResponse.json(null, { status: 500 }) : undefined,
      ),
    )
    const { container } = renderApp('/projects/clinic')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^ОшибкаКабинет не открыл карты проекта: сервис ответил ошибкойПовторить$/,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Карты проекта' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    broken = false
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('сеанс кончился на сервере — сказано войти заново, после входа открывается тот же экран', async () => {
    const user = userEvent.setup()
    const { container, router } = renderApp('/learning')
    await screen.findByRole('heading', { level: 1, name: 'База знаний' })

    setScenario('populated', { signedIn: false })
    await act(() => router.navigate({ to: '/projects/$project', params: { project: 'clinic' } }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Сеанс закончился')
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    await signIn()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' }),
    ).toBeInTheDocument()
  })
})
