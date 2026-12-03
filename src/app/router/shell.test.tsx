import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, setupSmallMap } from '@/app/testing'
import { type SaveStatus, useSaveStatus } from '@/entities/change'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'
import { closeToast, showToast } from '@/shared/ui/toast'

setupMockApi('populated')
setupSmallMap()

const MAP = '/projects/clinic/maps/zapis-k-vrachu'

const sections = () => within(screen.getByRole('navigation', { name: 'Разделы' }))
// Имя карты со статусом: запятая между ними скрыта от глаз, и вокруг неё в имени появляется пробел.
const named = (text: string) => new RegExp(`^${text.replace(', ', ' ?, ?')}$`)
const findScreen = (name: string) => screen.findByRole('heading', { level: 1, name })

function open(path: string) {
  const view = renderApp(path)
  const go = (to: string) => act(() => view.router.history.push(to))
  return { ...view, go, user: userEvent.setup() }
}

// Хранилище оболочки одно на файл, и этот тест первый: карт ещё не открывали.
describe('«Карта» и «Файлы»', () => {
  it('ведут туда, где карту выбирают, а после первой открытой — к последней', async () => {
    const { go } = open('/')
    const hrefs = () =>
      ['Карта', 'Файлы'].map((name) => sections().getByRole('link', { name }).getAttribute('href'))

    await findScreen('Проекты')
    expect(hrefs()).toEqual(['/', '/'])
    // Обе ведут на открытый экран, но он не их раздел.
    expect(sections().queryAllByRole('link', { current: 'page' })).toEqual([])

    go('/projects/clinic')
    await findScreen('Карты проекта «Сеть клиник»')
    await waitFor(() => expect(hrefs()).toEqual(['/projects/clinic', '/projects/clinic']))

    go(`${MAP}/changes`)
    await findScreen('Неразобранные правки: 2')
    await waitFor(() => expect(hrefs()).toEqual([MAP, `${MAP}/files`]))

    go('/learning')
    await findScreen('База знаний')
    expect(hrefs()).toEqual([MAP, `${MAP}/files`])

    go('/projects/stit-core')
    await findScreen('Карты проекта «stit-core»')
    await waitFor(() => expect(hrefs()).toEqual(['/projects/stit-core', '/projects/stit-core']))

    // Карты по этому адресу нет: она не запоминается, выход — к последней настоящей.
    go('/projects/clinic/maps/net-takoj')
    await findScreen('Страница не найдена')
    await waitFor(() => expect(hrefs()).toEqual([MAP, `${MAP}/files`]))
  })
})

describe('шапка', () => {
  it('метод: выбрана КПО, остальные — «в разработке» и не переключаются', async () => {
    const { user, container } = open('/')
    const button = await screen.findByRole('button', {
      name: 'Метод: КПО Карта процесса-опыта',
      expanded: false,
    })
    // Значок метода — подсказка справа, как у пунктов левой панели.
    expect(button).toHaveAttribute('data-tip', 'Карта процесса-опыта')
    expect(button).toHaveAttribute('data-tip-place', 'right')

    await user.click(button)
    const menu = within(screen.getByRole('menu', { name: 'Метод' }))
    const kpo = menu.getByRole('menuitemradio', { name: 'КПО Карта процесса-опыта', checked: true })
    const soon = menu.getAllByRole('menuitemradio', { checked: false })
    expect(kpo).toHaveFocus()
    expect(soon.map((item) => item.textContent)).toEqual([
      'КРИ Карта реализации историй в разработке',
      'КГ Карта гипотез в разработке',
      'SWOT LinkedSWOT в разработке',
    ])
    for (const item of soon) expect(item).toHaveAttribute('aria-disabled', 'true')
    expect(kpo).toHaveAttribute('aria-disabled', 'false')
    await expectNoA11yViolations(container)

    // Причину неготового метода показывает и нажатие — сразу, справа от пункта.
    await user.click(soon[0] as HTMLElement)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Метод ещё не подключён к кабинету')
    expect(soon[0]).toHaveAttribute('data-tip-place', 'right')

    await user.click(kpo)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('карта: имя без статуса, в списке — карты проекта и слово у устойчивой; выбор открывает карту и закрывает список', async () => {
    const { user, router, container } = open(MAP)
    // Первый в файле экран карты грузит ленивый модуль холста: под нагрузкой дольше секунды ожидания по умолчанию.
    const switcher = await screen.findByRole(
      'button',
      { name: named('Карта: Запись к врачу') },
      { timeout: 5000 },
    )
    // Имя, сокращённое многоточием, подсказка показывает целиком — под шапкой.
    expect(switcher).toHaveAttribute('data-tip', 'Запись к врачу')
    expect(switcher).toHaveAttribute('data-tip-overflow')
    expect(switcher).toHaveAttribute('data-tip-place', 'below')
    await user.click(switcher)

    const maps = within(screen.getByRole('navigation', { name: 'Сеть клиник' }))
    expect(
      maps.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Запись к врачу', MAP],
      ['Дозвон в клинику', '/projects/clinic/maps/dozvon-v-kliniku'],
      ['Забор биоматериала, устойчивая', '/projects/clinic/maps/zabor-biomateriala'],
      ['Все карты проекта', '/projects/clinic'],
      ['Проекты', '/'],
    ])
    expect(maps.getAllByRole('link', { current: 'page' })).toHaveLength(1)
    expect(maps.getByRole('link', { current: 'page' })).toHaveFocus()
    expect(maps.getByRole('link', { name: named('Запись к врачу') })).toHaveFocus()
    await expectNoA11yViolations(container)

    await user.click(maps.getByRole('link', { name: named('Забор биоматериала, устойчивая') }))
    await findScreen('Карта «Забор биоматериала»')
    expect(router.state.location.pathname).toBe('/projects/clinic/maps/zabor-biomateriala')
    expect(
      screen.getByRole('button', {
        name: named('Карта: Забор биоматериала'),
        expanded: false,
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Сеть клиник' })).not.toBeInTheDocument()
  })

  it('карта только для чтения — в шапке и в меню после имени «только для чтения», у черновика слова нет', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { readOnly: true },
    })
    const { user } = open(MAP)
    const switcher = await screen.findByRole(
      'button',
      { name: named('Карта: Запись к врачу, только для чтения') },
      { timeout: 5000 },
    )
    await user.click(switcher)

    const maps = within(screen.getByRole('navigation', { name: 'Сеть клиник' }))
    expect(
      maps.getByRole('link', { name: named('Запись к врачу, только для чтения') }),
    ).toBeInTheDocument()
    expect(maps.getByRole('link', { name: named('Дозвон в клинику') })).toBeInTheDocument()
    expect(
      maps.getByRole('link', { name: named('Забор биоматериала, устойчивая') }),
    ).toBeInTheDocument()
  })

  it('без карты — имя проекта, без проекта переключателя нет', async () => {
    const { user } = open('/projects/stit-core')
    await user.click(await screen.findByRole('button', { name: 'Проект: stit-core' }))

    const maps = within(screen.getByRole('navigation', { name: 'stit-core' }))
    expect(maps.getByRole('link', { name: 'Все карты проекта', current: 'page' })).toHaveFocus()
    expect(maps.getByRole('link', { name: named('Как работать со stit-core') })).toBeInTheDocument()

    await user.click(maps.getByRole('link', { name: 'Проекты' }))
    await findScreen('Проекты')
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^(Проект|Карта): / })).not.toBeInTheDocument(),
    )
  })

  it('запись правок: идёт, записано с временем, не записано; до первой правки строки нет', async () => {
    open(MAP)
    const header = within(await screen.findByRole('banner'))
    const set = (status: SaveStatus) => act(() => useSaveStatus.getState().setStatus(status))
    expect(header.queryByRole('status')).not.toBeInTheDocument()

    set({ kind: 'saving' })
    expect(header.getByRole('status')).toHaveTextContent('Правка записывается')

    set({ kind: 'written', at: new Date(2026, 0, 2, 9, 5) })
    expect(header.getByRole('status')).toHaveTextContent('Записано в 09:05')

    set({ kind: 'failed', failure: 'failed' })
    expect(header.getByRole('alert')).toHaveTextContent('Правка не записана')
    expect(header.queryByRole('status')).not.toBeInTheDocument()

    set({ kind: 'idle' })
    expect(header.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('на «Файлах» — когда кабинет записал файлы карты, а не запись правки; на карте — снова она', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { lastChangeAt: '2026-12-02 10:42' },
    })
    // Уход с карты, пока правка пишется, переспрашивает: правка встаёт в запись уже на «Файлах».
    const { go } = open(`${MAP}/files`)
    const header = within(await screen.findByRole('banner'))
    expect(await header.findByText(/^Записано в \d\d:\d\d$/)).toHaveAttribute('role', 'status')

    act(() => useSaveStatus.getState().setStatus({ kind: 'saving' }))
    expect(header.queryByText('Правка записывается')).not.toBeInTheDocument()
    expect(header.getByRole('status')).toHaveTextContent(/^Записано в \d\d:\d\d$/)

    go(MAP)
    expect(await header.findByText('Правка записывается')).toBeInTheDocument()
    expect(header.getByRole('status')).toHaveTextContent('Правка записывается')
    act(() => useSaveStatus.getState().setStatus({ kind: 'idle' }))
  })
})

describe('левая панель', () => {
  it('полоска — с именами и подсказками, раскрытая — с подписями; на другом экране такая же', async () => {
    const { user, go, container } = open('/learning')
    const toggle = await screen.findByRole('button', {
      name: 'Развернуть панель разделов',
      expanded: false,
    })
    const names = ['Карта', 'Файлы', 'Помощь']
    expect(
      sections()
        .getAllByRole('link')
        .map((link) => link.getAttribute('data-tip')),
    ).toEqual(names)
    // Подсказки полоски — справа: у пунктов через 8, у кнопки панели — через 12.
    const profile = sections().getByRole('button', { name: 'Профиль' })
    expect(profile).toHaveAttribute('data-tip-place', 'right')
    expect(toggle).toHaveAttribute('data-tip-place', 'right')
    expect(toggle).toHaveAttribute('data-tip-gap', '12')
    await user.hover(profile)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Профиль')
    await user.hover(toggle)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Развернуть панель разделов')
    expect(sections().queryByText('Файлы')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(toggle)
    expect(toggle).toHaveAccessibleName('Свернуть панель разделов')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // Кнопка левой панели подсказывает и у раскрытой панели — когда указатель сдвинулся после нажатия.
    await user.pointer({
      target: sections().getByRole('link', { name: 'Карта' }),
      coords: { x: 60 },
    })
    await user.pointer({ target: toggle, coords: { x: 20 } })
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Свернуть панель разделов')
    const links = sections().getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(names)
    for (const link of links) expect(link).not.toHaveAttribute('data-tip')
    expect(sections().getByText('Профиль')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    go('/')
    await findScreen('Проекты')
    expect(sections().getByText('Файлы')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Свернуть панель разделов' }))
    expect(sections().queryByText('Файлы')).not.toBeInTheDocument()
  })

  it('«Помощь» открывает статьи и на их экране отмечена — только она', async () => {
    const { user, router } = open('/')
    await findScreen('Проекты')
    const help = sections().getByRole('link', { name: 'Помощь' })
    expect(help).not.toHaveAttribute('aria-current')

    await user.click(help)
    await findScreen('База знаний')
    expect(router.state.location.pathname).toBe('/learning')
    expect(sections().getAllByRole('link', { current: 'page' })).toEqual([
      sections().getByRole('link', { name: 'Помощь' }),
    ])
    expect(sections().queryByRole('link', { name: 'База знаний' })).not.toBeInTheDocument()
  })
})

describe('выход', () => {
  it('завершает сессию на сервере и ведёт на вход; у гостя нет ни шапки, ни разделов', async () => {
    const { user, router, container } = open(MAP)
    const profile = await screen.findByRole('button', { name: 'Профиль' })
    expect(screen.queryByRole('menu', { name: 'Меню кабинета' })).not.toBeInTheDocument()
    await user.click(profile)
    const menu = within(screen.getByRole('menu', { name: 'Меню кабинета' }))
    // В меню подпись и выход: фокус — на первом пункте.
    expect(menu.getByRole('menuitem', { name: 'Подпись' })).toHaveFocus()
    await expectNoA11yViolations(container)

    await user.click(menu.getByRole('menuitem', { name: 'Выйти' }))

    await findScreen('Вход')
    expect(router.state.location.href).toBe('/login')
    expect(db.session.count()).toBe(0)
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('не прошёл — сказано в меню, человек остаётся на экране', async () => {
    const { user, router } = open('/learning')
    server.use(http.post('/api/auth/logout', () => HttpResponse.json(null, { status: 500 })))

    await user.click(await screen.findByRole('button', { name: 'Профиль' }))
    await user.click(screen.getByRole('menuitem', { name: 'Выйти' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось выйти')
    expect(router.state.location.pathname).toBe('/learning')
    expect(db.session.count()).toBe(1)
  })

  it('гость на входе не видит ни шапки, ни разделов', async () => {
    setScenario('populated', { signedIn: false })
    open('/login')

    await findScreen('Вход')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })
})

describe('карта и панель элемента', () => {
  it('элемент открывает панель рядом с картой, а сама карта не размонтируется', async () => {
    const { user, go, container } = open(MAP)
    const findCanvas = () => screen.findByRole('region', { name: 'Запись к врачу' })
    const canvas = await findCanvas()
    expect(screen.getByRole('main')).toContainElement(canvas)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    go(`${MAP}/elements/point-1`)
    const panel = await screen.findByRole('complementary', { name: 'Элемент карты' })
    expect(within(panel).getByRole('heading', { name: 'Выбор' })).toBeVisible()
    expect(screen.getByRole('main')).not.toContainElement(panel)
    expect(await findCanvas()).toBe(canvas)
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    expect(screen.getByRole('button', { name: 'Показать панель: Выбор' })).toBeInTheDocument()

    go(`${MAP}/elements/trigger-Т-1`)
    expect(await screen.findByRole('heading', { name: 'Есть время?' })).toBeVisible()
    expect(await findCanvas()).toBe(canvas)

    go(MAP)
    await waitFor(() => expect(screen.queryByRole('complementary')).not.toBeInTheDocument())
    expect(await findCanvas()).toBe(canvas)
  })
})

describe('смена экрана', () => {
  it('фокус — на заголовке нового экрана; первый экран и выбор знака на карте его не берут', async () => {
    const { go, user } = open('/')
    const projects = await findScreen('Проекты')
    expect(projects).not.toHaveFocus()

    go('/projects/clinic')
    const maps = await findScreen('Карты проекта «Сеть клиник»')
    await waitFor(() => expect(maps).toHaveFocus())

    // Пока карта грузится, на экране заголовок заготовки; пришли данные — фокус на заголовке открытой карты.
    go(MAP)
    await screen.findByRole('region', { name: 'Запись к врачу' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Карта «Запись к врачу»')

    const sign = within(screen.getByRole('region', { name: 'Запись к врачу' })).getByRole(
      'button',
      { name: 'Точка «Выбор»' },
    )
    await user.click(sign)
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
    expect(sign).toHaveFocus()
  })

  it('за листом следят, только пока на нём заголовок заготовки: пришёл заголовок экрана — наблюдатель отключён', async () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe')
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
    let release = (): void => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    // Карта отвечает, когда тест отпустит: до того на холсте заготовка.
    server.use(
      http.get('/api/projects/:id/maps/zapis-k-vrachu', async () => {
        await held
      }),
    )
    const { go } = open('/')
    await findScreen('Проекты')
    const main = screen.getByRole('main')
    const watchers = () =>
      observe.mock.contexts.filter((_, index) => observe.mock.calls[index]?.[0] === main)

    go('/projects/clinic')
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(watchers()).toEqual([])

    go(MAP)
    await waitFor(() => expect(watchers()).toHaveLength(1))
    expect(disconnect.mock.contexts).not.toContain(watchers()[0])
    release()

    await screen.findByRole('region', { name: 'Запись к врачу' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(disconnect.mock.contexts).toContain(watchers()[0])
    observe.mockRestore()
    disconnect.mockRestore()
  })

  it('карта — первый экран: заголовок заготовки сменился заголовком карты, а выбор знака фокус не уводит', async () => {
    const { user } = open(MAP)
    const region = await screen.findByRole('region', { name: 'Запись к врачу' })
    const sign = within(region).getByRole('button', { name: 'Точка «Выбор»' })
    await user.click(sign)
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
    expect(sign).toHaveFocus()
  })
})

describe('уведомления', () => {
  it('оболочка показывает их на любом экране; «Закрыть» убирает', async () => {
    const { user } = open('/')
    await findScreen('Проекты')
    let id = 0
    act(() => {
      id = showToast('Выгружено')
    })
    expect(screen.getByText('Выгружено')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByText('Выгружено')).not.toBeInTheDocument()
    act(() => closeToast(id))
  })
})

describe('подсказки', () => {
  it('кнопка с подсказкой показывает её на экране кабинета', async () => {
    const { user } = open(MAP)
    await screen.findByRole('region', { name: 'Запись к врачу' })
    await user.hover(screen.getByRole('button', { name: 'Вся карта' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Вся карта')
  })
})
