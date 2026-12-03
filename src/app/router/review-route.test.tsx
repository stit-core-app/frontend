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

function serve(access: 'editable' | 'read-only' = 'editable') {
  const { data } = mapResponse({
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
    lanes: [{ id: 'patient', name: 'Пациент', kind: 'актор' }],
    nodes: [
      { id: '3', type: 'point', lane: 'patient', name: 'Дозвон в клинику' },
      { id: '7.1', type: 'point', lane: 'patient', name: 'Ответ на напоминание' },
    ],
    links: [{ from: '3', to: '7.1', type: 'ток' }],
    zones: [{ id: 'z1', kind: 'серая зона', from: '3', to: '7.1', note: 'Кто перезванивает' }],
  })
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  server.use(
    http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () =>
      HttpResponse.json({
        data: {
          ...data,
          folder: { access, sync: 'ok', loaded: { at: '2026-11-29T10:00:00Z', by: 'агент' } },
          pending: [
            {
              n: 1,
              action: 'изменить',
              by: 'агент',
              at: '2026-12-03T05:00:00Z',
              state: 'допущение',
              refs: ['xpm:point:zapis-k-vrachu/3'],
            },
          ],
          comments: { open: 3, changed_at: '2026-12-02T13:00:00+03:00' },
        },
      }),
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
const review = () => within(screen.getByRole('complementary', { name: 'Что разобрать' }))
const panel = () =>
  within(
    screen.getByRole('complementary', {
      name: (name) => name === 'Элемент карты' || name === 'Что разобрать',
    }),
  )

describe('«Что разобрать» на карте', () => {
  it('островок: правки, находки и зоны числом; ответ на находку уменьшает число', async () => {
    serve()
    const { user, container } = await open(CLINIC)

    const button = await waitFor(() =>
      tool('Что разобрать. Правки: 1, находки: 4, зоны и пятна: 1'),
    )
    expect(button).toHaveTextContent('6')
    await user.click(button)
    expect(review().getByRole('button', { name: 'Неразобранные правки: 1' })).toBeVisible()
    expect(review().getByRole('button', { name: 'Серые зоны и белые пятна: 1' })).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(review().getByRole('button', { name: /Дозвон в клинику.*Смысловой аудит/ }))
    await user.click(review().getByRole('radio', { name: 'Нужна правка' }))
    await user.click(review().getByRole('button', { name: 'Ответить' }))

    expect(await review().findByRole('button', { name: 'Отменить' })).toBeVisible()
    await waitFor(() =>
      expect(tool('Что разобрать. Правки: 1, находки: 3, зоны и пятна: 1')).toBeVisible(),
    )
  })

  it('строка неразобранной правки ведёт к «Правкам» карты', async () => {
    serve()
    const { user, router } = await open(CLINIC)
    await user.click(await waitFor(() => tool(/^Что разобрать/)))

    await user.click(review().getByRole('button', { name: /^Правка 1/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/changes`))
  })

  it('элемент из разбора: над панелью «←» к «Что разобрать», она открывает вид снова', async () => {
    serve()
    const { user, router } = await open(CLINIC)
    await user.click(await waitFor(() => tool(/^Что разобрать/)))

    await user.click(review().getByRole('button', { name: /Дозвон в клинику.*Смысловой аудит/ }))
    await user.click(review().getByRole('button', { name: 'Открыть элемент: Дозвон в клинику' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-3`))

    const back = await screen.findByRole('button', { name: 'Назад: Что разобрать' })
    await user.click(back)
    expect(review().getByRole('button', { name: /^Находки проверки/ })).toBeVisible()

    await user.click(review().getByRole('button', { name: /Серая зона/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/zone-z1`))
    expect(panel().getByRole('button', { name: 'Назад: Что разобрать' })).toBeVisible()
  })

  it('из «Комментариев карты» — «←» к ним; выбор знака на карте его снимает', async () => {
    serve()
    const { user, router } = await open(CLINIC)
    await user.click(await waitFor(() => tool('Открытые комментарии: 3')))
    const comments = within(screen.getByRole('complementary', { name: 'Комментарии карты' }))

    await user.click(comments.getByRole('button', { name: /Дозвон в клинику/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-3`))
    expect(await screen.findByRole('button', { name: 'Назад: Комментарии карты' })).toBeVisible()

    const canvas = within(screen.getByRole('region', { name: 'Запись к врачу' }))
    await user.click(canvas.getByRole('button', { name: /^(Точка «)?Ответ на напоминание/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`${CLINIC}/elements/point-7.1`))
    expect(screen.queryByRole('button', { name: /^Назад:/ })).not.toBeInTheDocument()
  })

  it('карту только читают — ответа нет, находки видны', async () => {
    serve('read-only')
    const { user } = await open(CLINIC)

    await user.click(await waitFor(() => tool(/^Что разобрать/)))
    await user.click(review().getByRole('button', { name: /Дозвон в клинику.*Смысловой аудит/ }))

    expect(review().getByText('Чем грозит')).toBeVisible()
    expect(review().queryByRole('group', { name: 'Ответ' })).not.toBeInTheDocument()
  })
})
