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

setupMockApi('authenticated')
setupSmallMap()

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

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
      setScenario('populated')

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
    setScenario('populated')

    const { router } = renderApp('/login')

    expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it.each([
    ['/learning', 'База знаний'],
    [`${MAP}/files?tab=a`, 'Файлы карты «Запись к врачу»'],
    ['/net-takogo-adresa', 'Страница не найдена'],
  ])('гость на %s входит и попадает туда, куда шёл', async (path, heading) => {
    setScenario('populated')

    const { router } = renderApp(path)
    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toEqual({ redirect: path })

    await signIn()
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(router.state.location.href).toBe(path)
  })

  it('со стартового экрана адреса возврата нет: после входа — он же', async () => {
    setScenario('populated')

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
      setScenario('populated')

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

  it('проекты заказчиков: строка открывает карты проекта, учебного проекта в списке нет', async () => {
    const user = userEvent.setup()
    const { container } = renderApp('/')

    const row = await screen.findByRole('link', { name: 'Клиника klinika' })
    expect(row).toHaveAttribute('href', '/projects/klinika')
    expect(screen.queryByRole('link', { name: /stit-core/ })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(row)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' }),
    ).toBeInTheDocument()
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

  it('все проекты заказчиков в архиве — сказано об этом, списка в работе нет', async () => {
    server.use(
      http.get('/api/projects', () =>
        HttpResponse.json({
          data: [
            {
              id: 'id-apteka',
              org: 'apteka',
              name: 'Аптека',
              origin: 'connected',
              state: 'archived',
              strategy: 'apteka/strategy',
              version: 1,
              created_at: '2026-12-01T10:00:00Z',
              updated_at: '2026-12-01T10:00:00Z',
            },
          ],
          page: 1,
          size: 100,
          total: 1,
        }),
      ),
    )
    renderApp('/')

    expect(await screen.findByText('Все проекты в архиве')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Аптека/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Здесь появятся проекты заказчиков/)).not.toBeInTheDocument()
  })

  it('список проектов не пришёл — сказано, что делать; «Повторить» загружает список', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/projects', () =>
        broken ? HttpResponse.json(null, { status: 500 }) : undefined,
      ),
    )
    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
    broken = false
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('link', { name: 'Клиника klinika' })).toBeInTheDocument()
  })

  it('карты проекта: карточка ведёт на карту, в ней статус и модальность, последняя правка и неразобранные правки', async () => {
    const { container } = renderApp('/projects/klinika')
    await screen.findByRole('heading', { level: 1, name: 'Карты проекта «Клиника»' })
    const card = (name: string) => within(screen.getByRole('article', { name }))

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Дозвон в клинику', 'Забор биоматериала', 'Запись к врачу'])
    expect(
      card('Дозвон в клинику').getByRole('link', { name: 'Дозвон в клинику' }),
    ).toHaveAttribute('href', '/projects/klinika/maps/dozvon-v-kliniku')
    expect(card('Дозвон в клинику').getByText('черновик, как есть')).toBeInTheDocument()
    expect(card('Забор биоматериала').getByText('устойчивая, как есть')).toBeInTheDocument()
    expect(card('Запись к врачу').getByText('Последняя правка: 30 ноября')).toBeInTheDocument()
    expect(
      card('Запись к врачу').getByRole('link', { name: 'Неразобранные правки: 2' }),
    ).toHaveAttribute('href', '/projects/klinika/maps/zapis-k-vrachu/changes')
    expect(card('Дозвон в клинику').queryByText(/Последняя правка/)).not.toBeInTheDocument()
    expect(
      card('Дозвон в клинику').queryByRole('link', { name: /Неразобранные правки/ }),
    ).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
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
    expect(screen.getAllByRole('article')).toHaveLength(3)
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

  it('сбой сервиса — сказано, что делать; «Повторить» загружает экран', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/projects', () =>
        broken ? HttpResponse.json(null, { status: 500 }) : undefined,
      ),
    )
    const { container } = renderApp('/projects/klinika')

    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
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

    setScenario('populated')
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
