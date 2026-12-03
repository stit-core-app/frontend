import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp, setupSmallMap } from '@/app/testing'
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

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'
const API = '/api/projects/:id/maps/:map'

const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

describe('учебная карта', () => {
  // Большая карта раскладывается и ищется по ролям долго: ожидание и предел теста — с запасом.
  it('открывается внутри оболочки: холст, знаки и панель вида', { timeout: 20_000 }, async () => {
    const { container } = renderApp(CLINIC)

    const canvas = await screen.findByRole(
      'region',
      { name: 'Запись к врачу' },
      { timeout: 10_000 },
    )
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.getByRole('main')).toContainElement(canvas)
    expect(screen.getByRole('navigation', { name: 'Разделы' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Вся карта' })).toBeInTheDocument()
    expect(within(canvas).getAllByRole('button', { name: 'Точка «Хочу к врачу!»' })).toHaveLength(1)
    await expectNoA11yViolations(container)
  })

  it('карточка выбранной точки показывает имя, примечание, вход и выход', {
    timeout: 20_000,
  }, async () => {
    renderApp(`${CLINIC}/elements/point-11`)
    const panel = within(
      await screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 }),
    )
    expect(panel.getByRole('heading', { name: 'Оплата анализов' })).toBeVisible()
    expect(panel.getByText('₽ — только анализы вне полиса')).toBeVisible()
    expect(panel.getByText('направление с перечнем анализов')).toBeVisible()
    expect(panel.getByText('чек и договор')).toBeVisible()
  })
})

describe('страница карты', () => {
  setupSmallMap()

  it('гость уходит на вход', async () => {
    setScenario('populated', { signedIn: false })

    const { router } = renderApp(CLINIC)

    expect(await heading('Вход')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('имя карты — из списка карт проекта, как в шапке, а не из её содержимого', async () => {
    db.map.update({ where: { map: { equals: 'zapis-k-vrachu' } }, data: { name: 'Путь к врачу' } })

    renderApp(CLINIC)

    expect(await screen.findByRole('region', { name: 'Путь к врачу' })).toBeInTheDocument()
    expect(await heading('Карта «Путь к врачу»')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Карта: Путь к врачу/ })).toBeInTheDocument()
  })

  it('содержимое спрашивает по адресу: карту своего проекта', async () => {
    const asked: string[] = []
    server.use(
      http.get(API, ({ request }) => {
        asked.push(new URL(request.url).pathname)
      }),
    )

    renderApp('/projects/stit-core/maps/kak-rabotat')

    expect(
      await screen.findByRole('region', { name: 'Как работать со stit-core' }),
    ).toBeInTheDocument()
    const stitCore = db.project.findFirst({ where: { org: { equals: 'stit-core' } } })
    expect(asked).toEqual([`/api/projects/${stitCore?.id}/maps/kak-rabotat`])
  })

  it('пока карта грузится, говорит об этом', async () => {
    const reply = Promise.withResolvers<void>()
    server.use(http.get(API, () => reply.promise.then(() => undefined)))

    renderApp(`${CLINIC}/elements/point-1`)
    expect(await screen.findByText('Карта открывается')).toHaveAttribute('role', 'status')
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    reply.resolve()
    expect(await screen.findByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
    expect(screen.queryByText('Карта открывается')).not.toBeInTheDocument()
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it('новая карта без узлов — дорожки и что делать дальше', async () => {
    const { container } = renderApp('/projects/clinic/maps/zabor-biomateriala')

    const canvas = await screen.findByRole('region', { name: 'Забор биоматериала' })
    expect(within(canvas).getByRole('button', { name: 'Участник' })).toBeInTheDocument()
    expect(screen.getByText(/^Здесь появится карта процесса\./)).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('карта есть в списке, а содержимого нет — «Карта не найдена», без «Повторить»', async () => {
    server.use(http.get(API, () => new HttpResponse(null, { status: 404 })))
    const { container } = renderApp(`${CLINIC}/elements/point-1`)

    expect(await heading('Карта не найдена')).toBeInTheDocument()
    expect(
      screen.getByText('Возможно, в адресе опечатка или карты нет в этом проекте'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К картам проекта' })).toHaveAttribute(
      'href',
      '/projects/clinic',
    )
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Разделы' })).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it.each([
    [
      'причина от сервера — первой фразой',
      'сервис стратегии недоступен',
      () =>
        HttpResponse.json(
          { status: 503, detail: 'Сервис стратегии недоступен. Повторите позже.' },
          { status: 503 },
        ),
    ],
    ['ответ без причины', 'сервис ответил ошибкой', () => new HttpResponse(null, { status: 500 })],
    [
      'карта не по схеме',
      'сервис ответил ошибкой',
      () => HttpResponse.json(mapResponse({ xpm: 3 })),
    ],
    ['нет ответа', 'сервис ответил ошибкой', () => HttpResponse.error()],
  ])('не открылась: %s — причина, «Повторить» и путь к картам', async (_, reason, respond) => {
    const user = userEvent.setup()
    server.use(http.get(API, respond, { once: true }))
    const { container } = renderApp(CLINIC)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Кабинет не открыл карту: ${reason}. Проект и его карты на месте`,
    )
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'К картам проекта' })).toHaveAttribute(
      'href',
      '/projects/clinic',
    )
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('сеанс кончился, пока карта открывалась, — сказано войти заново, после входа карта открыта', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        API,
        () => {
          db.session.deleteMany({ where: {} })
          return new HttpResponse(null, { status: 401 })
        },
        { once: true },
      ),
    )
    const { router } = renderApp(CLINIC)

    expect(await screen.findByRole('alert')).toHaveTextContent('Сеанс закончился')
    await user.click(screen.getByRole('button', { name: 'Войти' }))
    await user.type(await screen.findByLabelText('Почта'), 'me@example.com')
    await user.type(screen.getByLabelText('Пароль'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
    expect(router.state.location.href).toBe(CLINIC)
  })

  it.each([500, 401])(
    'карта на экране остаётся, когда обновить её не вышло: %i',
    async (status) => {
      const { queryClient } = renderApp(CLINIC)
      const canvas = await screen.findByRole('region', { name: 'Запись к врачу' })
      server.use(http.get(API, () => new HttpResponse(null, { status })))

      await queryClient.refetchQueries({ queryKey: ['xpm-map'] })

      await waitFor(() =>
        expect(queryClient.getQueryState(['xpm-map', 'clinic', 'zapis-k-vrachu'])?.status).toBe(
          'error',
        ),
      )
      expect(screen.getByRole('region', { name: 'Запись к врачу' })).toBe(canvas)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )
})

const POINT = 'Точка «Выбор»'
const LANE = 'Пациент'

const scale = () =>
  within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('status')

describe('выбор на карте и адрес', () => {
  setupSmallMap()

  async function open(path: string) {
    const user = userEvent.setup()
    const { router } = renderApp(path)
    const canvas = await screen.findByRole('region', { name: 'Запись к врачу' })
    const inside = within(canvas)
    return {
      ...{ user, router, canvas },
      sign: (name: string) => inside.getByRole('button', { name }),
      // Кнопка без aria-label названа своим текстом.
      selected: () =>
        inside
          .queryAllByRole('button', { pressed: true })
          .map((button) => button.getAttribute('aria-label') ?? button.textContent),
      path: () => decodeURI(router.state.location.pathname),
      back: () => act(() => router.history.back()),
      forward: () => act(() => router.history.forward()),
    }
  }

  it.each([
    [POINT, 'point-1'],
    ['Триггер «Есть время?»', 'trigger-Т-1'],
    ['Событие «Симптомы»', 'event-С1'],
    [LANE, 'lane-1'],
  ])('%s: нажатие ведёт на elements/%s', async (name, element) => {
    const { user, sign, selected, path } = await open(CLINIC)
    expect(selected()).toEqual([])

    await user.click(sign(name))
    await waitFor(() => expect(selected()).toEqual([name]))
    expect(path()).toBe(`${CLINIC}/elements/${element}`)
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it.each([
    ['point-1', POINT],
    ['trigger-Т-1', 'Триггер «Есть время?»'],
    ['event-С1', 'Событие «Симптомы»'],
    ['lane-1', LANE],
  ])('прямая ссылка на elements/%s: выбрано «%s», панель открыта', async (element, name) => {
    const { selected, path } = await open(`${CLINIC}/elements/${element}`)

    expect(selected()).toEqual([name])
    expect(path()).toBe(`${CLINIC}/elements/${element}`)
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
  })

  it.each(['point-2', 'event-1', 'lane-', 'node-1', 'tochka-1', '1'])(
    'elements/%s на карте нет: она открыта, ничего не выбрано; пустое место ведёт на адрес карты',
    async (element) => {
      const { user, canvas, selected, path } = await open(`${CLINIC}/elements/${element}`)
      expect(selected()).toEqual([])

      await user.click(canvas)
      await waitFor(() => expect(path()).toBe(CLINIC))
    },
  )

  it('Esc и пустое место снимают выбор и ведут на адрес карты', async () => {
    const { user, canvas, sign, selected, path } = await open(CLINIC)

    await user.click(sign(POINT))
    await waitFor(() => expect(selected()).toEqual([POINT]))
    // Первый Esc прячет панель элемента, второй снимает выбор.
    await user.keyboard('{Escape}')
    expect(selected()).toEqual([POINT])
    await user.keyboard('{Escape}')
    await waitFor(() => expect(selected()).toEqual([]))
    expect(path()).toBe(CLINIC)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    await user.click(sign(LANE))
    await waitFor(() => expect(selected()).toEqual([LANE]))
    await user.click(canvas)
    await waitFor(() => expect(selected()).toEqual([]))
    expect(path()).toBe(CLINIC)
  })

  it('«Назад» и «Вперёд» ведут по выбранному', async () => {
    const { user, sign, selected, path, back, forward } = await open(CLINIC)
    await user.click(sign(POINT))
    await waitFor(() => expect(selected()).toEqual([POINT]))
    await user.click(sign(LANE))
    await waitFor(() => expect(selected()).toEqual([LANE]))

    back()
    await waitFor(() => expect(selected()).toEqual([POINT]))
    expect(path()).toBe(`${CLINIC}/elements/point-1`)

    back()
    await waitFor(() => expect(selected()).toEqual([]))
    expect(path()).toBe(CLINIC)

    forward()
    await waitFor(() => expect(selected()).toEqual([POINT]))
    expect(path()).toBe(`${CLINIC}/elements/point-1`)
  })

  it('холст один и тот же: масштаб не сбивают выбор, его снятие и «Назад»', async () => {
    const { user, canvas, sign, selected, back } = await open(CLINIC)
    const point = sign(POINT)
    await user.click(canvas)
    await user.keyboard('+')
    // масштаб страница узнаёт в конце плавного перехода
    await waitFor(() => expect(scale()).toHaveTextContent('100 %'))

    const same = () => {
      expect(screen.getByRole('region', { name: 'Запись к врачу' })).toBe(canvas)
      expect(sign(POINT)).toBe(point)
      expect(scale()).toHaveTextContent('100 %')
    }
    await user.click(point)
    await waitFor(() => expect(selected()).toEqual([POINT]))
    same()

    await user.keyboard('{Escape}')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(selected()).toEqual([]))
    same()

    back()
    await waitFor(() => expect(selected()).toEqual([POINT]))
    same()
  })

  it('у другой карты свой холст, даже если её уже открывали: масштаб прежней ей не достаётся', async () => {
    const { user, router } = await open(CLINIC)
    const go = async (path: string, name: string) => {
      act(() => router.history.push(path))
      return screen.findByRole('region', { name })
    }
    await go('/projects/clinic/maps/zabor-biomateriala', 'Забор биоматериала')
    const canvas = await go(CLINIC, 'Запись к врачу')
    await user.click(canvas)
    await user.keyboard('+')
    await waitFor(() => expect(scale()).toHaveTextContent('100 %'))

    const other = await go('/projects/clinic/maps/zabor-biomateriala', 'Забор биоматериала')
    expect(other).not.toBe(canvas)
    expect(scale()).toHaveTextContent('75 %')
  })

  it('повторное нажатие на выбранный знак снимает выбор и ведёт на адрес карты', async () => {
    const { user, sign, selected, path } = await open(CLINIC)

    await user.click(sign(POINT))
    await waitFor(() => expect(selected()).toEqual([POINT]))
    await user.click(sign(POINT))
    await waitFor(() => expect(selected()).toEqual([]))
    expect(path()).toBe(CLINIC)
  })

  it('повторное нажатие на дорожку и снятие без выбора адрес не трогают: ни записи в истории, ни запроса', async () => {
    let asked = 0
    server.use(
      http.get('/api/projects', () => {
        asked += 1
      }),
    )
    const { user, router, canvas, sign, selected } = await open(CLINIC)
    const loads = vi.fn()
    router.subscribe('onBeforeLoad', loads)

    await user.click(canvas)
    expect(router.history.length).toBe(1)
    expect(loads).not.toHaveBeenCalled()

    await user.click(sign(LANE))
    await waitFor(() => expect(selected()).toEqual([LANE]))
    await user.click(sign(LANE))
    expect(selected()).toEqual([LANE])
    expect(router.history.length).toBe(2)
    expect(loads).toHaveBeenCalledOnce()
    expect(asked).toBe(1)
  })
})
