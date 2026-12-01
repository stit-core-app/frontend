import { act, screen, waitFor, within } from '@testing-library/react'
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
  it.each(['/todos', '/profile'])(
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

  it('вошедший на /login уходит в кабинет', async () => {
    const { router } = renderApp('/login')

    expect(await screen.findByRole('heading', { level: 1, name: 'Профиль' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/profile')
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
    ['/learning', 'База знаний', ['База знаний']],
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

  it('сбой сервиса — сказано, что делать; «Повторить» загружает экран', async () => {
    const user = userEvent.setup()
    let broken = true
    server.use(
      http.get('/api/v1/projects/:project', () =>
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

describe('/todos', () => {
  it('показывает задачи пользователя', async () => {
    const { container } = renderApp('/todos')

    expect(await screen.findByRole('heading', { level: 1, name: 'Задачи' })).toBeInTheDocument()
    const main = within(screen.getByRole('main'))
    expect(main.getAllByRole('listitem')).toHaveLength(3)
    await expectNoA11yViolations(container)
  })

  it('добавляет задачу: она в списке и на сервере, поле очищено', async () => {
    const user = userEvent.setup()
    renderApp('/todos')
    const input = await screen.findByLabelText('Заголовок задачи')

    await user.type(input, 'Купить молоко')
    await user.click(screen.getByRole('button', { name: 'Добавить' }))

    expect(await screen.findByText('Купить молоко')).toBeInTheDocument()
    await waitFor(() => expect(db.todo.count()).toBe(4))
    const main = within(screen.getByRole('main'))
    await waitFor(() => expect(main.getAllByRole('listitem')).toHaveLength(4))
    expect(input).toHaveValue('')
  })

  it('отмечает задачу и удаляет её', async () => {
    const user = userEvent.setup()
    renderApp('/todos')
    const [first] = await screen.findAllByRole('checkbox')
    expect(first).not.toBeChecked()

    await user.click(first as HTMLElement)
    await waitFor(() => expect(screen.getAllByRole('checkbox')[0]).toBeChecked())

    await user.click(screen.getAllByRole('button', { name: /^Delete / })[0] as HTMLElement)
    const main = within(screen.getByRole('main'))
    await waitFor(() => expect(main.getAllByRole('listitem')).toHaveLength(2))
  })

  it('пустой список — подсказка вместо списка', async () => {
    db.todo.deleteMany({ where: {} })

    renderApp('/todos')

    expect(await screen.findByText('Пока пусто. Добавь первую задачу.')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('/profile', () => {
  it('показывает карточку вошедшего пользователя', async () => {
    renderApp('/profile')

    expect(await screen.findByRole('heading', { level: 1, name: 'Профиль' })).toBeInTheDocument()
    const card = screen.getByRole('article')
    expect(within(card).getByText('Я')).toBeInTheDocument()
    expect(within(card).getByText('me@example.com')).toBeInTheDocument()
  })
})
