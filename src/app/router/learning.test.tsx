import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, setupSmallMap } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

// База знаний — ленивый модуль: без прогрева первый тест файла платит за его загрузку и под нагрузкой не укладывается
// в секунду ожидания findByRole.
beforeAll(async () => {
  await Promise.all([import('@/pages/_cabinet.learning.lazy'), import('@/entities/xpm-hint')])
})

const MAP_API = '/api/projects/:id/maps/:map'

const article = () => screen.findByRole('region', { name: 'Что такое карта — за минуту' })

describe('База знаний', () => {
  it('оглавление — пять разделов со статьями по порядку; «Начать за …» — время статей «Начать»', async () => {
    const { container } = renderApp('/learning')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'База знаний' }),
    ).toBeInTheDocument()
    const toc = screen.getByRole('navigation', { name: 'База знаний' })
    expect(within(toc).getByRole('heading', { name: 'Начать за 6 минут' })).toBeInTheDocument()
    expect(within(toc).getByText('Пройдено 0 из 4')).toBeInTheDocument()
    expect(
      within(toc)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Что такое карта — за минуту',
      'Как пользоваться кабинетом',
      'Кто что делает',
      'Путь',
      'Зачем метод',
      'Как строится карта',
      'Нотация карты',
      'Как подготовиться к встрече',
      'Как работать с агентом',
      'Как помочь агенту и не мешать ему',
      'Как отдать агенту расшифровку',
      'Понятия',
    ])
    expect(within(toc).getByRole('link', { name: 'Что такое карта — за минуту' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(toc).getByRole('heading', { name: 'Метод' })).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('статья с доски: время чтения, пункты, рисунки с именами и подписями, «Дальше» — ко второй', async () => {
    renderApp('/learning')

    const region = await article()
    expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Что такое карта — за минуту',
    )
    expect(within(region).getByText('1 минута чтения')).toBeInTheDocument()
    expect(within(region).getAllByRole('listitem')[0]).toHaveTextContent(
      /^Дорожки — участники процесса сверху вниз\./,
    )
    expect(
      within(region).getByRole('img', { name: /^Четыре дорожки по порядку: пациент/ }),
    ).toBeInTheDocument()
    expect(
      within(region).getByRole('img', { name: /^Точки записи к врачу по порядку\./ }),
    ).toBeInTheDocument()
    expect(
      within(region).getByRole('img', { name: /^Линии на дорожках пациента и администратора\./ }),
    ).toBeInTheDocument()
    expect(
      within(region).getByText('Знаки карты. Легенда на карте показывает те, что на ней есть'),
    ).toBeInTheDocument()
    expect(within(region).getByText('линия тока')).toBeInTheDocument()
    // Блок под точкой — имя точки без номера, как на доске; номер — только у точки на рисунках точек и линий.
    const under = (name: string) => (_: string, element: Element | null) =>
      element?.tagName === 'SPAN' && element.textContent === name
    expect(within(region).getByText(under('Подбор врача и слота'))).toBeInTheDocument()
    expect(within(region).queryByText(under('Подбор врача и слота, 4'))).not.toBeInTheDocument()
    expect(within(region).getByText('«Пока ищу окно, на линии копятся звонки»')).toBeInTheDocument()
    expect(within(region).getByText('Средства')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Дальше' })).toHaveAttribute(
      'data-tip',
      'Как пользоваться кабинетом',
    )
  })

  it('«Нотация карты»: рисунки линий и знаков — с подписями, как в статье с доски', async () => {
    renderApp('/learning?panel=notation')

    const region = await screen.findByRole('region', { name: 'Нотация карты' })
    expect(within(region).getByText('4 минуты чтения')).toBeInTheDocument()
    expect(
      within(region).getByRole('img', { name: /^Линии на дорожках пациента и администратора\./ }),
    ).toBeInTheDocument()
    expect(
      within(region).getByText('Знаки карты. Легенда на карте показывает те, что на ней есть'),
    ).toBeInTheDocument()
  })

  it('«В этой статье» — выделенные начала пунктов; первый — текущий', async () => {
    renderApp('/learning')
    await article()

    const parts = screen.getByRole('navigation', { name: 'В этой статье' })
    const links = within(parts).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Дорожки',
      'Ключевые точки',
      'Под каждой точкой',
      'Линии',
    ])
    expect(links[0]).toHaveAttribute('aria-current', 'location')
  })

  it('пункт «В этой статье» делает раздел текущим и ставит на него фокус; тот же пункт ещё раз — прежний раздел', async () => {
    const user = userEvent.setup()
    renderApp('/learning')
    const region = await article()
    const parts = screen.getByRole('navigation', { name: 'В этой статье' })

    await user.click(within(parts).getByRole('link', { name: 'Линии' }))
    expect(within(parts).getByRole('link', { name: 'Линии' })).toHaveAttribute(
      'aria-current',
      'location',
    )
    expect(within(parts).getByRole('link', { name: 'Дорожки' })).not.toHaveAttribute('aria-current')
    expect(
      within(region)
        .getAllByRole('listitem')
        .find((item) => item.textContent?.startsWith('Линии:')),
    ).toHaveFocus()

    await user.click(within(parts).getByRole('link', { name: 'Линии' }))
    expect(within(parts).getByRole('link', { name: 'Дорожки' })).toHaveAttribute(
      'aria-current',
      'location',
    )
  })

  it('неизвестная статья в адресе — открыта первая статья оглавления', async () => {
    renderApp('/learning?panel=net-takoj')

    expect(await article()).toBeInTheDocument()
  })

  it('«Открыть тестовую карту» открывает «Как работать со stit-core» встроенного проекта', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/learning')
    await article()

    await user.click(await screen.findByRole('button', { name: 'Открыть тестовую карту' }))

    expect(
      await screen.findByRole('region', { name: 'Как работать со stit-core' }, { timeout: 5000 }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/projects/stit-core/maps/kak-rabotat')
  })

  it.each([
    [
      'в установке нет встроенного проекта «stit-core»',
      () => db.project.delete({ where: { org: { equals: 'stit-core' } } }),
    ],
    [
      'в проекте «stit-core» нет карты «Как работать со stit-core»',
      () => db.map.update({ where: { map: { equals: 'kak-rabotat' } }, data: { map: 'drugaya' } }),
    ],
  ])('%s — кнопки «Открыть тестовую карту» нет совсем, отказа тоже', async (_, change) => {
    change()
    const { queryClient } = renderApp('/learning')
    await article()
    await waitFor(() =>
      expect(queryClient.getQueryState(['project', 'stit-core'])?.status).toBe('success'),
    )

    await expect(
      screen.findByRole('button', { name: 'Открыть тестовую карту' }, { timeout: 300 }),
    ).rejects.toThrow()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('тестовая карта не открылась — База знаний на месте, над ней причина и «Повторить»', async () => {
    const user = userEvent.setup()
    server.use(
      http.get(
        MAP_API,
        () => HttpResponse.json({ detail: 'Сервер недоступен. Повторите позже.' }, { status: 503 }),
        { once: true },
      ),
    )
    const { router } = renderApp('/learning')
    await article()

    await user.click(await screen.findByRole('button', { name: 'Открыть тестовую карту' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл тестовую карту: сервер недоступен. База знаний доступна и без неё',
    )
    expect(router.state.location.pathname).toBe('/learning')
    expect(screen.getByRole('region', { name: 'Что такое карта — за минуту' })).toBeInTheDocument()

    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Повторить' }))
    expect(
      await screen.findByRole('region', { name: 'Как работать со stit-core' }, { timeout: 5000 }),
    ).toBeInTheDocument()
  })

  it('причину сервер не назвал — в сообщении общая: сервис ответил ошибкой', async () => {
    const user = userEvent.setup()
    server.use(http.get(MAP_API, () => new HttpResponse(null, { status: 500 }), { once: true }))
    renderApp('/learning')
    await article()

    await user.click(await screen.findByRole('button', { name: 'Открыть тестовую карту' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Кабинет не открыл тестовую карту: сервис ответил ошибкой',
    )
  })
})
