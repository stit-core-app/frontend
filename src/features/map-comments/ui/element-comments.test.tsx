import { useQuery } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { commentTime, mapCommentsQueryOptions, threadsAt } from '@/entities/comment'
import { projectQueryOptions } from '@/entities/project'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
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
import type { CommentHome } from '../lib/home'
import { useCommentsUi } from '../model/store'
import { ElementComments, focusCommentField } from './element-comments'

setupMockApi('populated')

const clinicId = () => db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''

function Harness({
  home,
  removed = false,
  readOnly = false,
}: {
  home: CommentHome
  removed?: boolean | undefined
  readOnly?: boolean | undefined
}) {
  const { data } = useQuery(mapCommentsQueryOptions('clinic', 'zapis-k-vrachu'))
  if (!data) return null
  return (
    <ElementComments
      project="clinic"
      map="zapis-k-vrachu"
      home={home}
      threads={threadsAt(data.threads, home.ref)}
      removed={removed}
      readOnly={readOnly}
    />
  )
}

async function open(
  ref: string,
  options: { removed?: boolean; readOnly?: boolean; at?: CommentHome['at'] } = {},
) {
  const user = userEvent.setup()
  const queryClient = createTestQueryClient()
  await queryClient.fetchQuery(projectQueryOptions('clinic'))
  await queryClient.fetchQuery(xpmMapQueryOptions('clinic', 'zapis-k-vrachu'))
  const home: CommentHome = options.at ? { ref, at: options.at } : { ref }
  const view = renderWithProviders(
    <Harness home={home} removed={options.removed} readOnly={options.readOnly} />,
    { queryClient },
  )
  await waitFor(() =>
    expect([...screen.queryAllByRole('listitem'), ...screen.queryAllByRole('textbox')]).not.toEqual(
      [],
    ),
  )
  return { user, ...view }
}

const field = () => screen.getByRole('textbox', { name: 'Комментарий' })
const send = () => screen.getByRole('button', { name: 'Прокомментировать' })

beforeEach(() => {
  useCommentsUi.setState({ removed: null, failed: null, lost: null, target: null })
})

describe('раздел «Комментарии» панели элемента', () => {
  it('веток нет — пустой раздел и поле; пустой текст не уходит', async () => {
    const { user, container } = await open('xpm:point:zapis-k-vrachu/2')
    let posted = false
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') posted = true
    })

    expect(screen.getByText('Здесь появятся вопросы и сомнения')).toBeVisible()
    expect(
      screen.getByText('Вопрос, сомнение или поправка — себе и тому, кому передадут карту'),
    ).toBeVisible()
    await user.click(send())

    expect(screen.getByText('Введите текст комментария')).toBeVisible()
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveFocus()
    server.events.removeAllListeners('request:start')
    expect(posted).toBe(false)
    await user.type(field(), 'В')
    expect(screen.queryByText('Введите текст комментария')).toBeNull()
    await expectNoA11yViolations(container)
  })

  it('удалённую не вернуть — сообщение на её месте у этого элемента, пока не запишут новое', async () => {
    useCommentsUi.setState({
      lost: { where: 'clinic/zapis-k-vrachu', home: 'xpm:point:zapis-k-vrachu/2' },
    })
    const { user, container } = await open('xpm:point:zapis-k-vrachu/2')

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Ошибка')
    expect(alert).toHaveTextContent('Комментарий уже не вернуть: карту перенесли из файлов')
    expect(screen.queryByText('Здесь появятся вопросы и сомнения')).toBeNull()
    await expectNoA11yViolations(container)

    await user.type(field(), 'Вопрос заново')
    await user.click(send())
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(screen.getByText('Вопрос заново', { selector: 'p' })).toBeVisible()
  })

  it('сообщение о другом элементе здесь не показывается', async () => {
    useCommentsUi.setState({
      lost: { where: 'clinic/zapis-k-vrachu', home: 'xpm:point:zapis-k-vrachu/3' },
    })
    await open('xpm:point:zapis-k-vrachu/2')

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Здесь появятся вопросы и сомнения')).toBeVisible()
  })

  it('новый комментарий встаёт открытым с подписью и временем; поле пустеет', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/2')

    await user.type(field(), 'Почему здесь два шага?')
    await user.click(send())

    expect(await screen.findByText('Почему здесь два шага?')).toBeVisible()
    expect(screen.getByText('открыт')).toBeVisible()
    expect(field()).toHaveValue('')
  })

  it('ветки элемента: открытые первыми, решённая — кто и когда; записи — подпись, время и текст', async () => {
    await open('xpm:point:zapis-k-vrachu/3')

    const items = screen
      .getAllByRole('listitem')
      .filter((item) => item.dataset.thread !== undefined)
    expect(items).toHaveLength(1)
    const [first] = items
    if (!first) throw new Error('нет ветки')
    expect(within(first).getByText('открыт')).toBeVisible()
    expect(within(first).getByText('name')).toBeVisible()
    expect(
      within(first).getByText(`агент, ${commentTime('2026-12-02T09:40:00+03:00')}`),
    ).toBeVisible()
    expect(
      within(first).getByText('Точка: так её называет регистратура, канал — телефон'),
    ).toBeVisible()
  })

  it('решённая ветка: «решён: кто, когда» и «Открыть снова»; открыть и решить снова — фокус на новой кнопке', async () => {
    const { user } = await open('xpm:lane:zapis-k-vrachu/lab')

    expect(
      screen.getByText(`решён: Аналитик, ${commentTime('2026-12-02T12:30:00+03:00')}`),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Открыть снова' }))
    const resolve = await screen.findByRole('button', { name: 'Решить комментарий' })
    await waitFor(() => expect(resolve).toHaveFocus())

    await user.click(resolve)
    const reopen = await screen.findByRole('button', { name: 'Открыть снова' })
    await waitFor(() => expect(reopen).toHaveFocus())
  })

  it('ответ: над полем — кому, «Отмена» и Esc снимают ответ; ответ встаёт в ветку', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/7.1')
    const caption = `Ответ на комментарий: агент, ${commentTime('2026-12-02T11:20:00+03:00')}`

    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    expect(screen.getByText(caption)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ответить' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    expect(screen.queryByText(caption)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    await waitFor(() => expect(field()).toHaveFocus())
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(screen.queryByText(caption)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    await user.type(field(), 'Звонит ещё раз{Escape}')
    expect(screen.queryByText(caption)).toBeNull()
    expect(field()).toHaveValue('Звонит ещё раз')

    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    await user.click(send())
    expect(await screen.findByText('Звонит ещё раз')).toBeVisible()
    expect(screen.queryByText(caption)).toBeNull()
    expect(screen.getAllByText(/^Я, /)).toHaveLength(1)
  })

  it('удаление без окна: ветка уходит, курсор — в поле', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/7.1')

    await user.click(screen.getByRole('button', { name: 'Удалить комментарий' }))

    await waitFor(() => expect(screen.getByText('Здесь появятся вопросы и сомнения')).toBeVisible())
    await waitFor(() => expect(field()).toHaveFocus())
  })

  it('запись не прошла — сообщение с «Повторить», текст в поле остаётся', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/2')
    server.use(
      http.post(
        `/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments`,
        () => HttpResponse.json({ status: 500, code: 'INTERNAL' }, { status: 500 }),
        { once: true },
      ),
    )

    await user.type(field(), 'Вопрос')
    await user.click(send())

    const alert = await screen.findByRole('alert')
    expect(
      within(alert).getByText('Кабинет не записал комментарий, но текст не пропал — повторите'),
    ).toBeVisible()
    expect(field()).toHaveValue('Вопрос')
    server.use(
      http.post(
        `/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments`,
        () => HttpResponse.json({ status: 500, code: 'INTERNAL' }, { status: 500 }),
        { once: true },
      ),
    )
    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(field()).toHaveValue('Вопрос')
    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    await waitFor(() => expect(field()).toHaveValue(''))
    expect(screen.getByText('Вопрос', { selector: 'p' })).toBeVisible()
  })

  it('решение не записалось — сообщение, кнопка прежняя и фокус на ней', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/7.1')
    server.use(
      http.post(
        `/api/projects/${clinicId()}/maps/zapis-k-vrachu/comments/2/state`,
        () => HttpResponse.json({ status: 500, code: 'INTERNAL' }, { status: 500 }),
        { once: true },
      ),
    )
    const resolve = screen.getByRole('button', { name: 'Решить комментарий' })

    await user.click(resolve)

    expect(await screen.findByRole('alert')).toBeVisible()
    expect(resolve).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Открыть снова' })).toBeNull()
  })

  it('элемента нет: новой ветки не начать, в ответ — можно', async () => {
    const { user } = await open('xpm:point:zapis-k-vrachu/5.1', { removed: true })

    expect(screen.queryByRole('textbox', { name: 'Комментарий' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ответить' }))
    expect(field()).toBeVisible()
  })

  it('карту только читают — ни поля, ни действий', async () => {
    await open('xpm:point:zapis-k-vrachu/3', { readOnly: true })

    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('открыт')).toBeVisible()
  })

  it('у линии — где встанет комментарий: у какого знака', async () => {
    await open('xpm:trigger:zapis-k-vrachu/Т1', {
      at: { sign: 'trigger', point: 'Запишусь на сайте?' },
    })

    expect(
      screen.getByText(
        'Комментарий встанет у триггера «Запишусь на сайте?»: у линии нет своего адреса',
      ),
    ).toBeVisible()
  })

  it('строка списка карты привела к ветке — ветка отмечена; «К комментариям» ставит курсор в поле', async () => {
    useCommentsUi.setState({
      target: { where: 'clinic/zapis-k-vrachu', home: 'xpm:point:zapis-k-vrachu/3', id: 1 },
    })
    await open('xpm:point:zapis-k-vrachu/3')

    const hot = screen.getAllByRole('listitem').find((item) => item.dataset.thread === '1')
    expect(hot).toHaveAttribute('data-hot', 'true')
    focusCommentField()
    expect(field()).toHaveFocus()
  })
})
