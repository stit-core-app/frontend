import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { sessionQueryKey } from '@/entities/session'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  renderWithProviders,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { SignInForm } from './sign-in-form'

// Сценарий populated: пользователь analitik / password123 есть, сессии нет.
setupMockApi('populated')

async function setup() {
  const user = userEvent.setup()
  const onSignedIn = vi.fn()
  const view = renderWithProviders(<SignInForm onSignedIn={onSignedIn} />)
  const login = await screen.findByLabelText('Логин')
  const password = screen.getByLabelText('Пароль')
  const submit = screen.getByRole('button', { name: 'Войти' })
  const signIn = async (loginValue: string, passwordValue: string) => {
    await user.type(login, loginValue)
    await user.type(password, passwordValue)
    await user.click(submit)
  }
  return { ...view, user, onSignedIn, login, password, submit, signIn }
}

describe('SignInForm', () => {
  it('входит с верной парой: сессия в кеше, дальше ведёт страница', async () => {
    const { signIn, onSignedIn, queryClient } = await setup()

    await signIn(' analitik ', 'password123')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce())
    expect(queryClient.getQueryData(sessionQueryKey)).toMatchObject({ email: 'me@example.com' })
    expect(db.session.count()).toBe(1)
  })

  it('неверная пара — сообщение в role=alert, вход не считается сделанным', async () => {
    const { signIn, onSignedIn, submit, queryClient } = await setup()

    await signIn('analitik', 'не-тот-пароль')

    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный логин или пароль')
    expect(onSignedIn).not.toHaveBeenCalled()
    expect(queryClient.getQueryData(sessionQueryKey)).toBeUndefined()
    expect(submit).toBeEnabled()
  })

  it('сбой сервера и ответ не по контракту — «сервис не отвечает», а не вход', async () => {
    const { signIn, onSignedIn, user, submit } = await setup()
    server.use(http.post('/api/v1/auth/login', () => HttpResponse.json(null, { status: 500 })))
    await signIn('analitik', 'password123')
    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')

    server.use(http.post('/api/v1/auth/login', () => HttpResponse.json({ userId: 1 })))
    await user.click(submit)
    await waitFor(() => expect(submit).toBeEnabled())
    expect(screen.getByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
    expect(onSignedIn).not.toHaveBeenCalled()
  })

  it('пустые поля — ошибки у полей, запрос не уходит; исправленное поле их снимает', async () => {
    const { user, login, password, submit } = await setup()
    let requests = 0
    server.use(
      http.post('/api/v1/auth/login', () => {
        requests += 1
      }),
    )
    expect(login).toHaveAttribute('aria-invalid', 'false')
    expect(login).not.toHaveAccessibleDescription()

    await user.click(submit)
    expect(login).toHaveAttribute('aria-invalid', 'true')
    expect(login).toHaveAccessibleDescription('Введите логин')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAccessibleDescription('Введите пароль')
    expect(requests).toBe(0)

    await user.type(login, 'a')
    expect(login).toHaveAttribute('aria-invalid', 'false')
    expect(password).toHaveAttribute('aria-invalid', 'true')
  })

  it('поля подсказывают менеджеру паролей, что в них; пароль скрыт', async () => {
    const { login, password } = await setup()

    expect(login).toHaveAttribute('autocomplete', 'username')
    expect(password).toHaveAttribute('autocomplete', 'current-password')
    expect(password).toHaveAttribute('type', 'password')
  })

  it('пока запрос в пути, кнопка заблокирована и подписана «Входим…»', async () => {
    const { signIn, submit, onSignedIn } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.post('/api/v1/auth/login', () => reply.promise.then(() => undefined)))

    await signIn('analitik', 'password123')

    await waitFor(() => expect(submit).toBeDisabled())
    expect(submit).toHaveTextContent('Входим…')
    reply.resolve()
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce())
  })

  it('не имеет axe-нарушений — и с ошибками полей', async () => {
    const { container, user, submit } = await setup()
    await expectNoA11yViolations(container)

    await user.click(submit)
    await expectNoA11yViolations(container)
  })
})
