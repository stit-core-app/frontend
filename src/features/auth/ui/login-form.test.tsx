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
import { LoginForm } from './login-form'

// Сценарий populated: пользователь me@example.com / password123 есть, сессии нет.
setupMockApi('populated')

async function setup() {
  const user = userEvent.setup()
  const view = renderWithProviders(<LoginForm />, { stubs: ['/profile'] })
  const email = await screen.findByLabelText('Email')
  const password = screen.getByLabelText('Пароль')
  const submit = screen.getByRole('button', { name: 'Войти' })
  const fill = async (emailValue: string, passwordValue: string) => {
    await user.type(email, emailValue)
    await user.type(password, passwordValue)
  }
  return { ...view, user, email, password, submit, fill }
}

describe('LoginForm', () => {
  it('входит с верной парой: сессия в кеше, переход в кабинет', async () => {
    const { user, fill, submit, router, queryClient } = await setup()

    await fill('me@example.com', 'password123')
    await user.click(submit)

    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
    expect(queryClient.getQueryData(sessionQueryKey)).toMatchObject({ email: 'me@example.com' })
    expect(db.session.count()).toBe(1)
  })

  it('неверная пара — сообщение об ошибке в role=alert, форма остаётся на месте', async () => {
    const { user, fill, submit, router, queryClient } = await setup()

    await fill('me@example.com', 'wrong-password')
    await user.click(submit)

    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный email или пароль')
    expect(router.state.location.pathname).toBe('/')
    expect(queryClient.getQueryData(sessionQueryKey)).toBeUndefined()
    expect(submit).toBeEnabled()
  })

  it('сбой сервера — ошибка показана, а не проглочена', async () => {
    const { user, fill, submit, router } = await setup()
    server.use(http.post('/api/v1/auth/login', () => HttpResponse.json(null, { status: 500 })))

    await fill('me@example.com', 'password123')
    await user.click(submit)

    expect(await screen.findByRole('alert')).not.toHaveTextContent('Неверный email или пароль')
    expect(router.state.location.pathname).toBe('/')
  })

  it('показывает ошибки полей и не шлёт запрос, пока ввод не проходит LoginSchema', async () => {
    const { user, email, password, fill, submit } = await setup()
    let requests = 0
    server.use(
      http.post('/api/v1/auth/login', () => {
        requests += 1
      }),
    )

    await fill('не-почта', '12345')
    await user.click(submit)

    expect(screen.getByText('Введи корректный email')).toBeInTheDocument()
    expect(screen.getByText('Минимум 6 символов')).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(requests).toBe(0)

    // Граница пароля — ровно 6 символов; исправленное поле перестаёт быть aria-invalid.
    await user.type(password, '6')
    await user.clear(email)
    await user.type(email, 'me@example.com')
    expect(screen.queryByText('Минимум 6 символов')).not.toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'false')
  })

  it('пока запрос в пути, кнопка заблокирована и подписана «Входим…»', async () => {
    const { user, fill, submit } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.post('/api/v1/auth/login', () => reply.promise.then(() => undefined)))

    await fill('me@example.com', 'password123')
    await user.click(submit)

    await waitFor(() => expect(submit).toBeDisabled())
    expect(submit).toHaveTextContent('Входим…')
    reply.resolve()
    await waitFor(() => expect(db.session.count()).toBe(1))
  })

  it('не имеет axe-нарушений — и с ошибками полей', async () => {
    const { container, user, fill, submit } = await setup()
    await expectNoA11yViolations(container)

    await fill('не-почта', '1')
    await user.click(submit)
    await expectNoA11yViolations(container)
  })
})
