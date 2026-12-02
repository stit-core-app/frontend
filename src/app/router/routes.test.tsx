import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, setupSmallMap } from '@/app/testing'
import {
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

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
  it.each(['/projects/klinika', MAP])(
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

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Проекты заказчиков' }),
    ).toBeInTheDocument()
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

  it('со стартового экрана адреса возврата нет: после входа — он же', async () => {
    setScenario('populated', { signedIn: false })

    const { router } = renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Вход' })
    expect(router.state.location.href).toBe('/login')

    await signIn()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Проекты заказчиков' }),
    ).toBeInTheDocument()
    expect(router.state.location.href).toBe('/')
  })

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'learning'])(
    'адрес возврата %s — не адрес кабинета: после входа — стартовый экран',
    async (target) => {
      setScenario('populated', { signedIn: false })

      const { router } = renderApp(`/login?redirect=${encodeURIComponent(target)}`)
      await signIn()

      await screen.findByRole('heading', { level: 1, name: 'Проекты заказчиков' })
      expect(router.state.location.href).toBe('/')
    },
  )
})

describe('экраны кабинета', () => {
  it.each([
    ['/', 'Проекты заказчиков', []],
    ['/learning', 'База знаний', ['Помощь']],
    ['/projects/klinika', 'Карты проекта «Клиника»', ['Карта']],
    [`${MAP}/changes`, 'Неразобранные правки', ['Карта']],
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
    '/projects/klinika/maps/kak-rabotat',
    '/projects/klinika/maps/net-takoj/files',
  ])(
    '%s — такого на сервере нет: «не найдено» внутри оболочки, выход — к проектам',
    async (path) => {
      renderApp(path)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Страница не найдена' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'К проектам заказчиков' })).toHaveAttribute(
        'href',
        '/',
      )
      expect(screen.getByRole('navigation', { name: 'Разделы' })).toBeInTheDocument()
    },
  )

  it('карты в пути дольше секунды — заголовок и заготовка со словом статуса; пришли — экран', async () => {
    const reply = Promise.withResolvers<void>()
    server.use(http.get('/api/projects/:id/maps', () => reply.promise.then(() => undefined)))
    const { container } = renderApp('/projects/klinika')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта' }, { timeout: 3000 }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Карты открываются')
    await expectNoA11yViolations(container)

    reply.resolve()
    expect(
      await screen.findByRole(
        'heading',
        { level: 1, name: 'Карты проекта «Клиника»' },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Карты открываются')).not.toBeInTheDocument()
  })

  it.each([
    ['/', 'Проекты заказчиков', 'Проекты открываются'],
    ['/projects/klinika', 'Карты проекта', 'Карты открываются'],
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

  it('проекты: учебный проект первой строкой, за ним заказчики; строка открывает карты проекта', async () => {
    const user = userEvent.setup()
    const { container } = renderApp('/')

    const row = await screen.findByRole('link', { name: 'Клиника klinika' })
    expect(row).toHaveAttribute('href', '/projects/klinika')
    const [builtin, ...rest] = within(screen.getByRole('main')).getAllByRole('link')
    expect(builtin).toHaveAccessibleName('Учебный проект stit-core')
    expect(builtin).toHaveAttribute('href', '/projects/stit-core')
    expect(rest).toHaveLength(1)
    expect(rest[0]).toBe(row)
    expect(screen.queryByText(/^Здесь появятся проекты заказчиков/)).not.toBeInTheDocument()
    expect(screen.queryByText('Все проекты в архиве')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(row)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' }),
    ).toBeInTheDocument()
  })

  it('проектов больше страницы списка — показано и всего от одной базы, со встроенным', async () => {
    setScenario('overflow-many')
    renderApp('/')

    expect(await screen.findByText('Показано 100 из 120')).toBeInTheDocument()
    const rows = within(screen.getByRole('main')).getAllByRole('link')
    expect(rows).toHaveLength(100)
    expect(rows[0]).toHaveAccessibleName('Учебный проект stit-core')
    expect(screen.getByRole('link', { name: 'Клиника klinika' })).toBeInTheDocument()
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
    expect(screen.queryByRole('link', { name: /klinika/ })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('в списке один учебный проект — он первой строкой, и сказано, кто подключает проекты заказчиков', async () => {
    server.use(listed([BUILTIN]))
    const { container } = renderApp('/')

    expect(await screen.findByText(/^Здесь появятся проекты заказчиков/)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getAllByRole('link').at(0)).toHaveAccessibleName(
      'Учебный проект stit-core',
    )
    expect(screen.queryByText('Все проекты в архиве')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('все проекты заказчиков в архиве — сказано об этом; в работе только учебный', async () => {
    server.use(listed([BUILTIN, { ...VIEW, state: 'archived' }]))
    renderApp('/')

    expect(await screen.findByText('Все проекты в архиве')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Учебный проект stit-core' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Аптека/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Здесь появятся проекты заказчиков/)).not.toBeInTheDocument()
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
    expect(
      screen.getByRole('heading', { level: 1, name: 'Проекты заказчиков' }),
    ).toBeInTheDocument()
    await expectNoA11yViolations(container)

    broken = false
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('link', { name: 'Клиника klinika' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['/', 'Кабинет не открыл список проектов: сервис ответил ошибкой'],
    ['/projects/klinika', 'Кабинет не открыл карты проекта: сервис ответил ошибкой'],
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
    renderApp('/projects/klinika')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл карты проекта: хранилище карт недоступно',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent('Повторите позже')
  })

  it.each([
    ['связи нет', '/', () => HttpResponse.error()],
    [
      'экран без своего сообщения',
      '/projects/klinika/maps/zapis-k-vrachu',
      () => HttpResponse.json(null, { status: 500 }),
    ],
  ])('%s — экран «Сервис кабинета не отвечает»', async (_, path, reply) => {
    server.use(http.get('/api/projects', reply))
    renderApp(path)

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
    expect(screen.queryByText(/^Кабинет не открыл/)).not.toBeInTheDocument()
  })

  it('карты проекта: карточка ведёт на карту, в ней статус и модальность, последняя правка и неразобранные правки', async () => {
    const { container } = renderApp('/projects/klinika')
    await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' })
    const card = (name: string) => within(screen.getByRole('article', { name }))

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      'Как работать со stit-core',
      'Запись к врачу',
      'Дозвон в клинику',
      'Забор биоматериала',
    ])
    expect(
      card('Дозвон в клинику').getByRole('link', { name: 'Дозвон в клинику' }),
    ).toHaveAttribute('href', '/projects/klinika/maps/dozvon-v-kliniku')
    // Ссылка на карту по умолчанию открывается там, где карта живёт, — во встроенном проекте.
    expect(
      card('Как работать со stit-core').getByRole('link', { name: 'Как работать со stit-core' }),
    ).toHaveAttribute('href', '/projects/stit-core/maps/kak-rabotat')
    expect(screen.getByRole('article', { name: 'Как работать со stit-core' })).toHaveTextContent(
      'только чтение, как есть',
    )
    expect(screen.getByRole('article', { name: 'Дозвон в клинику' })).toHaveTextContent(
      'черновик, как есть',
    )
    expect(screen.getByRole('article', { name: 'Забор биоматериала' })).toHaveTextContent(
      'устойчивая, как есть',
    )
    expect(card('Запись к врачу').getByText('Последняя правка: 30 ноября')).toBeInTheDocument()
    expect(
      card('Запись к врачу').getByRole('link', { name: 'Неразобранные правки: 2' }),
    ).toHaveAttribute('href', '/projects/klinika/maps/zapis-k-vrachu/changes')
    expect(card('Дозвон в клинику').queryByText(/Последняя правка/)).not.toBeInTheDocument()
    expect(
      card('Дозвон в клинику').queryByRole('link', { name: /Неразобранные правки/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/^Показано/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^Проект в архиве/)).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it.each([
    ['Дозвон в клинику', 'черновик', 'Карта собирает поправки, её уточняют'],
    ['Забор биоматериала', 'устойчивая', 'Карту только читают и комментируют'],
    ['Дозвон в клинику', 'как есть', 'Реальное положение дел и опыт'],
  ])('подсказка в карточке «%s» у «%s» — что это значит', async (name, word, tip) => {
    const user = userEvent.setup()
    renderApp('/projects/klinika')

    const card = await screen.findByRole('article', { name })
    await user.hover(within(card).getByText(word))
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
  })

  it('подсказки модальности «как будет» и «гибрид»; у встроенной карты — «карта-пример»', async () => {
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
    renderApp('/projects/klinika')
    await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' })

    for (const [name, word, tip] of [
      ['Будущее', 'как будет', 'Целевая конфигурация процесса'],
      ['Смесь', 'гибрид', 'Из «как есть» собирают «как будет»'],
      ['Пример', 'только чтение', 'Карта-пример, её только читают'],
    ] as const) {
      const target = within(screen.getByRole('article', { name })).getByText(word)
      await user.hover(target)
      expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
      await user.unhover(target)
    }
  })

  it('проект в архиве — над картами «К сведению» и путь к списку проектов', async () => {
    setScenario('archived-deleted')
    const { container } = renderApp('/projects/klinika')

    expect(
      await screen.findByText(
        'Проект в архиве, его можно только читать. Вернуть из архива можно в списке проектов',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('К сведению')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К проектам заказчиков' })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('article')).toHaveLength(4)
    await expectNoA11yViolations(container)
  })

  it('карт больше страницы списка — сотня карточек со ссылкой первой; показано и всего от одной базы', async () => {
    setScenario('overflow-many')
    renderApp('/projects/klinika')

    expect(await screen.findByText('Показано 100 из 150')).toBeInTheDocument()
    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(100)
    expect(cards[0]).toHaveAccessibleName('Как работать со stit-core')
  })

  it('поиск карт: по названию без учёта регистра; не нашлось — «Сбросить поиск» возвращает все', async () => {
    const user = userEvent.setup()
    const { container } = renderApp('/projects/klinika')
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
    expect(screen.getAllByRole('article')).toHaveLength(4)

    await user.type(search, 'как работать')
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  it('карт в проекте нет — сказано, откуда они появятся', async () => {
    server.use(
      http.get('/api/projects/:id/maps', () =>
        HttpResponse.json({ data: null, page: 1, size: 100, total: 0 }),
      ),
    )
    renderApp('/projects/klinika')

    expect(await screen.findByText(/Здесь появятся карты процессов/)).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('своих карт нет, ссылка есть — карточка ссылки и сказано, откуда появятся свои', async () => {
    server.use(
      http.get('/api/projects/:id/maps', () =>
        HttpResponse.json({
          data: [
            {
              ...LISTED,
              map: 'kak-rabotat',
              name: 'Как работать со stit-core',
              default: true,
              link: { project: 'id-stit-core', org: 'stit-core' },
            },
          ],
          page: 1,
          size: 100,
          total: 1,
        }),
      ),
    )
    const { container } = renderApp('/projects/klinika')

    expect(await screen.findByText(/Здесь появятся карты процессов/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Как работать со stit-core' })).toHaveAttribute(
      'href',
      '/projects/stit-core/maps/kak-rabotat',
    )
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await expectNoA11yViolations(container)
  })

  it('карты проекта не пришли — сообщение у места под заголовком; «Повторить» загружает экран', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/projects', () =>
        broken ? HttpResponse.json(null, { status: 500 }) : undefined,
      ),
    )
    const { container } = renderApp('/projects/klinika')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^ОшибкаКабинет не открыл карты проекта: сервис ответил ошибкойПовторить$/,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Карты проекта' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    broken = false
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('сеанс кончился на сервере — сказано войти заново, после входа открывается тот же экран', async () => {
    const user = userEvent.setup()
    const { container, router } = renderApp('/learning')
    await screen.findByRole('heading', { level: 1, name: 'База знаний' })

    setScenario('populated', { signedIn: false })
    await act(() => router.navigate({ to: '/projects/$project', params: { project: 'klinika' } }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Сеанс закончился')
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    await signIn()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' }),
    ).toBeInTheDocument()
  })
})
