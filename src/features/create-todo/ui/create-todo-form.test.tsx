import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  renderWithProviders,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { CreateTodoForm } from './create-todo-form'

setupMockApi('authenticated')

async function setup() {
  const user = userEvent.setup()
  const view = renderWithProviders(<CreateTodoForm />)
  const input = await screen.findByLabelText('Заголовок задачи')
  const submit = screen.getByRole('button', { name: 'Добавить' })
  return { ...view, user, input, submit }
}

describe('CreateTodoForm', () => {
  it('создаёт задачу по Enter и очищает поле', async () => {
    const { user, input } = await setup()

    await user.type(input, 'Купить молоко{Enter}')

    await waitFor(() => expect(db.todo.count()).toBe(4))
    expect(db.todo.findFirst({ where: { title: { equals: 'Купить молоко' } } })).not.toBeNull()
    await waitFor(() => expect(input).toHaveValue(''))
  })

  it('пустой заголовок и заголовок из пробелов не уходят на сервер', async () => {
    const { user, input, submit } = await setup()

    await user.click(submit)
    await user.type(input, '   ')
    await user.click(submit)

    expect(db.todo.count()).toBe(3)
  })

  it('при отказе сервера текст остаётся в поле для повтора', async () => {
    const { user, input, submit } = await setup()
    server.use(http.post('/api/v1/todos', () => HttpResponse.json(null, { status: 500 })))

    await user.type(input, 'Не сохранится')
    await user.click(submit)

    await waitFor(() => expect(submit).toBeEnabled())
    expect(input).toHaveValue('Не сохранится')
    expect(db.todo.count()).toBe(3)
  })

  it('пока запрос в пути, кнопка заблокирована', async () => {
    const { user, input, submit } = await setup()
    const reply = Promise.withResolvers<void>()
    server.use(http.post('/api/v1/todos', () => reply.promise.then(() => undefined)))

    await user.type(input, 'Купить молоко')
    await user.click(submit)

    await waitFor(() => expect(submit).toBeDisabled())
    reply.resolve()
    await waitFor(() => expect(submit).toBeEnabled())
  })

  it('отменяет нативную отправку формы: страница не перезагружается', async () => {
    const { input } = await setup()

    // fireEvent возвращает false, когда обработчик вызвал preventDefault.
    expect(fireEvent.submit(input)).toBe(false)
  })

  it('не имеет axe-нарушений', async () => {
    const { container } = await setup()
    await expectNoA11yViolations(container)
  })
})
