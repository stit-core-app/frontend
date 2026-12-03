import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay } from 'msw'
import { sessionQueryKey } from '@/entities/session'
import {
  createTestQueryClient,
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  renderWithProviders,
  server,
  setupMockApi,
} from '@/shared/lib/testing'
import { SignatureDialog } from './signature-dialog'

setupMockApi('populated')

const failure = (status: number, code: string, detail?: string) =>
  HttpResponse.json({ status, title: 'x', code, ...(detail && { detail }) }, { status })

function open(reason: 'first' | 'other' = 'other', queryClient = createTestQueryClient()) {
  const onClose = vi.fn()
  const onSet = vi.fn()
  renderWithProviders(<SignatureDialog reason={reason} onClose={onClose} onSet={onSet} />, {
    queryClient,
  })
  return { onClose, onSet, user: userEvent.setup() }
}

const dialog = () => screen.getByRole('dialog', { name: 'Задать подпись' })
const field = () => screen.findByRole('textbox', { name: 'Подпись' })
const submit = () => within(dialog()).getByRole('button', { name: 'Задать подпись' })
const me = () => db.user.findFirst({ where: { email: { equals: 'me@example.com' } } })

describe('окно «Задать подпись»', () => {
  it('из меню: зачем подпись, в поле — заданная раньше; «Задать подпись» — «Подпись задана»', async () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(sessionQueryKey, { id: 'u', email: 'me@example.com', name: 'Я' })
    const { user } = open('other', queryClient)

    expect(await field()).toHaveValue('Я')
    expect(await field()).toHaveAttribute('maxlength', '200')
    expect(dialog()).toHaveTextContent(
      'Подписью отмечены правки, комментарии, метки, подтверждения и ответы, учётной записи за ней нет',
    )
    expect(await field()).toHaveAccessibleDescription('Имя или роль, например «аналитик студии»')
    await expectNoA11yViolations(document.body)

    await user.clear(await field())
    await user.type(await field(), '  аналитик студии ')
    await user.click(submit())

    expect(await within(dialog()).findByRole('status')).toHaveTextContent('Подпись задана')
    expect(me()?.name).toBe('аналитик студии')
    expect(queryClient.getQueryState(sessionQueryKey)?.isInvalidated).toBe(true)
    expect(await field()).toHaveValue('аналитик студии')
    expect(dialog()).not.toHaveTextContent('Подписью отмечены')

    await user.type(await field(), '!')
    expect(within(dialog()).queryByRole('status')).not.toBeInTheDocument()
  })

  it('пустая подпись — ошибка у поля, запроса нет; ввод снимает ошибку', async () => {
    let patched = false
    server.use(
      http.patch('/api/users/:id', () => {
        patched = true
        return undefined
      }),
    )
    const { user } = open()

    await user.clear(await field())
    await user.type(await field(), '   ')
    await user.click(submit())

    expect(await field()).toHaveAccessibleDescription('Укажите подпись: имя или роль')
    expect(await field()).toHaveAttribute('aria-invalid', 'true')
    expect(patched).toBe(false)
    await user.type(await field(), 'Я')
    expect(await field()).toHaveAttribute('aria-invalid', 'false')
  })

  it('перед первой записью: без подписи правку не записать; Enter задаёт подпись и отдаёт окно открывшему', async () => {
    db.user.update({ where: { email: { equals: 'me@example.com' } }, data: { name: '' } })
    const { user, onSet } = open('first')

    expect(await field()).toHaveValue('')
    expect(dialog()).toHaveTextContent(
      'Подпись нужна, чтобы записать правку: ею подписаны правки, комментарии, метки, подтверждения и ответы',
    )
    await user.type(await field(), 'Аналитик{Enter}')

    await waitFor(() => expect(onSet).toHaveBeenCalledOnce())
    expect(me()?.name).toBe('Аналитик')
    expect(screen.queryByText('Подпись задана')).not.toBeInTheDocument()
  })

  it('подпись не записалась — сообщение, введённое на месте; «Закрыть» отдаёт окно открывшему', async () => {
    server.use(http.patch('/api/users/:id', () => failure(503, 'REQUEST_TIMEOUT')))
    const { user, onClose } = open()

    await user.clear(await field())
    await user.type(await field(), 'Роль')
    await user.click(submit())

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Кабинет не записал подпись, но введённое не пропало — повторите',
    )
    expect(await field()).toHaveValue('Роль')
    await user.click(within(dialog()).getByRole('button', { name: 'Закрыть' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it.each([
    [
      'словами сервера',
      () => failure(503, 'REQUEST_TIMEOUT', 'Сервис недоступен.'),
      'Кабинет не открыл подпись: сервис недоступен',
    ],
    [
      'без слов',
      () => failure(503, 'REQUEST_TIMEOUT'),
      'Кабинет не открыл подпись: сервис ответил ошибкой',
    ],
    [
      'не по контракту',
      () => HttpResponse.json({ data: { id: '' } }),
      'Кабинет не открыл подпись: сервис ответил ошибкой',
    ],
  ])(
    'подпись не открылась (%s) — причина и «Повторить»; пока открывается — заготовка',
    async (_, answer, text) => {
      let fail = true
      server.use(
        http.get('/api/users/me', async () => {
          await delay(30)
          return fail ? answer() : undefined
        }),
      )
      const { user } = open()

      expect(await screen.findByText('Подпись открывается')).toBeInTheDocument()
      const alert = await within(dialog()).findByRole('alert')
      expect(alert).toHaveTextContent(text)
      expect(
        within(dialog()).queryByRole('button', { name: 'Задать подпись' }),
      ).not.toBeInTheDocument()

      fail = false
      await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
      expect(await field()).toHaveValue('Я')
    },
  )
})
