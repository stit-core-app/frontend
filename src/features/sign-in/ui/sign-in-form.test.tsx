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

// Сценарий populated: пользователь me@example.com / password123 есть, сессии нет.
setupMockApi('populated', { signedIn: false })

async function setup() {
  const user = userEvent.setup()
  const onSignedIn = vi.fn()
  const view = renderWithProviders(<SignInForm onSignedIn={onSignedIn} />)
  const email = await screen.findByLabelText('Почта')
  const password = screen.getByLabelText('Пароль')
  const submit = screen.getByRole('button', { name: 'Войти' })
  const signIn = async (emailValue: string, passwordValue: string) => {
    await user.type(email, emailValue)
    await user.type(password, passwordValue)
    await user.click(submit)
  }
  return { ...view, user, onSignedIn, email, password, submit, signIn }
}

describe('SignInForm', () => {
  it('входит с верной парой: сессия в кеше, дальше ведёт страница', async () => {
    const { signIn, onSignedIn, queryClient } = await setup()

    await signIn(' me@example.com ', 'password123')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce())
    expect(queryClient.getQueryData(sessionQueryKey)).toMatchObject({ email: 'me@example.com' })
    expect(db.session.count()).toBe(1)
  })

  it('неверная пара — сообщение в role=alert, вход не считается сделанным', async () => {
    const { signIn, onSignedIn, submit, queryClient } = await setup()

    await signIn('me@example.com', 'не-тот-пароль')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Почта или пароль не подошли. Проверьте раскладку и Caps Lock',
    )
    expect(onSignedIn).not.toHaveBeenCalled()
    expect(queryClient.getQueryData(sessionQueryKey)).toBeUndefined()
    expect(submit).toBeEnabled()
  })

  it('сбой сервера и ответ не по контракту — «сервис не отвечает», а не вход', async () => {
    const { signIn, onSignedIn, user, submit } = await setup()
    server.use(http.post('/api/auth/login', () => HttpResponse.json(null, { status: 500 })))
    await signIn('me@example.com', 'password123')
    expect(await screen.findByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')

    server.use(http.post('/api/auth/login', () => HttpResponse.json({ userId: 1 })))
    await user.click(submit)
    await waitFor(() => expect(submit).toBeEnabled())
    expect(screen.getByRole('alert')).toHaveTextContent('Сервис кабинета не отвечает')
    expect(onSignedIn).not.toHaveBeenCalled()
  })

  it('пустые поля — ошибки у полей, запрос не уходит; исправленное поле их снимает', async () => {
    const { user, email, password, submit } = await setup()
    let requests = 0
    server.use(
      http.post('/api/auth/login', () => {
        requests += 1
      }),
    )
    expect(email).toHaveAttribute('aria-invalid', 'false')
    expect(email).not.toHaveAccessibleDescription()

    await user.click(submit)
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Введите почту')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAccessibleDescription('Введите пароль')
    expect(requests).toBe(0)

    await user.type(email, 'me')
    await user.click(submit)
    expect(email).toHaveAccessibleDescription('Введите почту целиком: с «@» и доменом')
    expect(requests).toBe(0)

    await user.type(email, '@example.com')
    expect(email).toHaveAttribute('aria-invalid', 'false')
    expect(password).toHaveAttribute('aria-invalid', 'true')
  })

  it('поля подсказывают менеджеру паролей, что в них; почту браузер не правит, пароль скрыт', async () => {
    const { email, password } = await setup()

    expect(email).toHaveAttribute('type', 'text')
    expect(email).toHaveAttribute('inputmode', 'email')
    expect(email).toHaveAttribute('autocomplete', 'username')
    expect(password).toHaveAttribute('autocomplete', 'current-password')
    expect(password).toHaveAttribute('type', 'password')
  })

  it('пока запрос в пути, кнопка ждёт: нажать нельзя, фокус на ней, рядом — «Вход…» в живой области', async () => {
    const { signIn, submit, onSignedIn } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.post('/api/auth/login', () => reply.promise.then(() => undefined)))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    await signIn('me@example.com', 'password123')

    await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'true'))
    expect(submit).toHaveFocus()
    expect(submit).toHaveAccessibleName('Войти')
    expect(screen.getByRole('status')).toHaveTextContent('Вход…')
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
