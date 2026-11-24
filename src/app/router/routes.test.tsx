import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { db, expectNoA11yViolations, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

describe('охрана маршрутов', () => {
  it.each(['/todos', '/profile'])('гость на %s уходит на /login', async (path) => {
    setScenario('populated')

    const { router } = renderApp(path)

    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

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
})

describe('/todos', () => {
  it('показывает задачи пользователя и разделы кабинета в шапке', async () => {
    const { container } = renderApp('/todos')

    expect(await screen.findByRole('heading', { level: 1, name: 'Задачи' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    const nav = screen.getByRole('navigation')
    expect(within(nav).getByRole('link', { name: 'Профиль' })).toHaveAttribute('href', '/profile')
    expect(within(nav).getByRole('link', { name: 'Задачи' })).toHaveAttribute('href', '/todos')
    expect(screen.getByRole('button', { name: 'Выйти (me@example.com)' })).toBeInTheDocument()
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
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(4))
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
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))
  })

  it('пустой список — подсказка вместо списка', async () => {
    db.todo.deleteMany({ where: {} })

    renderApp('/todos')

    expect(await screen.findByText('Пока пусто. Добавь первую задачу.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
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

describe('app-shell', () => {
  it('гостю — только главная и «Войти»', async () => {
    setScenario('populated')

    renderApp('/')

    expect(await screen.findByRole('link', { name: 'Войти' })).toHaveAttribute('href', '/login')
    const nav = screen.getByRole('navigation')
    expect(within(nav).getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Выйти/ })).not.toBeInTheDocument()
  })

  it('«Выйти» завершает сессию на сервере и возвращает шапку гостя', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: /Выйти/ }))

    expect(await screen.findByRole('link', { name: 'Войти' })).toBeInTheDocument()
    expect(db.session.count()).toBe(0)
  })
})
