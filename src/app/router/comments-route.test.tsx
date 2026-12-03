import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp } from '@/app/testing'
import { useCommentsUi } from '@/features/map-comments'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

function mapOf(access: 'editable' | 'read-only' = 'editable') {
  const { data } = mapResponse({
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
    lanes: [
      { id: 'patient', name: 'Пациент', kind: 'актор' },
      { id: 'lab', name: 'Лаборатория', kind: 'актор' },
    ],
    nodes: [
      { id: '3', type: 'point', lane: 'patient', name: 'Дозвон в клинику' },
      { id: '7.1', type: 'point', lane: 'patient', name: 'Ответ на напоминание' },
    ],
    links: [{ from: '3', to: '7.1', type: 'ток' }],
  })
  return {
    data: {
      ...data,
      folder: { access, sync: 'ok', loaded: { at: '2026-11-29T10:00:00Z', by: 'агент' } },
      comments: { open: 3, changed_at: '2026-12-02T13:00:00+03:00' },
    },
  }
}

function serve(access?: 'editable' | 'read-only') {
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  server.use(
    http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () =>
      HttpResponse.json(mapOf(access)),
    ),
  )
}

beforeAll(async () => {
  await import('@/pages/_cabinet.projects.$project.maps.$map._canvas.lazy')
})

beforeEach(() => {
  useCommentsUi.setState({ removed: null, failed: null, lost: null, target: null })
})

async function open(path: string) {
  const user = userEvent.setup()
  const view = renderApp(path)
  await screen.findByRole('region', { name: 'Запись к врачу' }, { timeout: 10_000 })
  return { user, ...view }
}

const tool = (name: string | RegExp) =>
  within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('button', { name })
const panel = () => within(screen.getByRole('complementary', { name: 'Элемент карты' }))
const panelShown = () =>
  screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 5000 })

describe('комментарии на карте', () => {
  it('островок: открытые ветки числом; вид «Комментарии карты»; строка ведёт в панель элемента', async () => {
    serve()
    const { user, container, router } = await open(CLINIC)

    const comments = await waitFor(() => tool('Открытые комментарии: 3'))
    await user.click(comments)
    const view = within(screen.getByRole('complementary', { name: 'Комментарии карты' }))
    expect(view.getByRole('button', { name: 'Открытые: 3' })).toBeVisible()
    expect(view.getByRole('button', { name: 'Решённые: 1' })).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(view.getByRole('button', { name: /Дозвон в клинику/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-3`))
    await panelShown()
    const notes = await panel().findByRole('button', { name: 'Комментарии: 1' })
    expect(notes).toHaveAttribute('aria-expanded', 'true')
    expect(panel().getByText('Точка: так её называет регистратура, канал — телефон')).toBeVisible()
  })

  it('у знака — число открытых веток; нажатие открывает панель на первой из них', async () => {
    serve()
    const { user, router } = await open(CLINIC)
    const canvas = within(screen.getByRole('region', { name: 'Запись к врачу' }))

    const mark = await canvas.findByRole('button', {
      name: 'Комментарии, 1: Ответ на напоминание',
    })
    expect(canvas.getByRole('button', { name: 'Комментарии, 1: Дозвон в клинику' })).toBeVisible()
    await user.click(mark)

    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-7.1`))
    await panelShown()
    expect(await panel().findByRole('button', { name: 'Комментарии: 1' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(
      panel().getByText('Что делает администратор, если пациент не ответил на напоминание?'),
    ).toBeVisible()
  })

  it('«К комментариям» раскрывает раздел и ставит курсор в поле; новый комментарий встаёт в ветки', async () => {
    serve()
    const { user } = await open(`${CLINIC}/elements/point-7.1`)

    const notes = await panel().findByRole('button', { name: 'Комментарии: 1' })
    expect(notes).toHaveAttribute('aria-expanded', 'false')
    await user.click(panel().getByRole('button', { name: 'К комментариям' }))
    expect(notes).toHaveAttribute('aria-expanded', 'true')
    const field = panel().getByRole('textbox', { name: 'Комментарий' })
    expect(field).toHaveFocus()

    await user.type(field, 'Перезвонить завтра?')
    await user.click(panel().getByRole('button', { name: 'Прокомментировать' }))
    expect(await panel().findByText('Перезвонить завтра?')).toBeVisible()
    expect(panel().getByRole('button', { name: 'Комментарии: 2' })).toBeVisible()
    await waitFor(() => expect(tool('Открытые комментарии: 4')).toBeVisible())
  })

  it('Ctrl+Z после удаления ветки возвращает её', async () => {
    serve()
    const { user } = await open(`${CLINIC}/elements/point-7.1`)
    await user.click(await panel().findByRole('button', { name: 'К комментариям' }))

    await user.click(panel().getByRole('button', { name: 'Удалить комментарий' }))
    expect(await screen.findByText('Комментарий удалён')).toBeVisible()
    await waitFor(() =>
      expect(panel().getByText('Здесь появятся вопросы и сомнения')).toBeVisible(),
    )

    screen.getByRole('region', { name: 'Запись к врачу' }).focus()
    await user.keyboard('{Control>}z{/Control}')
    expect(
      await panel().findByText('Что делает администратор, если пациент не ответил на напоминание?'),
    ).toBeVisible()
  })

  it('элемента нет на карте — панель показывает его ветки: в них отвечают', async () => {
    serve()
    await open(`${CLINIC}/elements/point-5.1`)

    await panelShown()
    expect(await panel().findByText('Элемента нет на карте')).toBeVisible()
    expect(
      await panel().findByText('Перенос записи убрали с карты — он идёт отдельной картой?'),
    ).toBeVisible()
    expect(panel().getByRole('button', { name: 'Ответить' })).toBeVisible()
    expect(panel().queryByRole('textbox', { name: 'Комментарий' })).toBeNull()
  })

  it('панель линии: ветки — у знака, из которого она выходит', async () => {
    serve()
    const { user } = await open(`${CLINIC}/elements/link-3>7.1`)

    await user.click(await panel().findByRole('button', { name: 'Комментарии: 1' }))
    expect(
      panel().getByText(
        'Комментарий встанет у точки «Дозвон в клинику»: у линии нет своего адреса',
      ),
    ).toBeVisible()
  })

  it('карту только читают: иконки комментариев нет, у элемента без веток нет и раздела', async () => {
    serve('read-only')
    await open(`${CLINIC}/elements/point-7.1`)

    expect(await panel().findByRole('button', { name: 'Комментарии: 1' })).toBeVisible()
    expect(panel().queryByRole('button', { name: 'Ответить' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Открытые комментарии/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Комментарии, / })).toBeNull()
  })
})
