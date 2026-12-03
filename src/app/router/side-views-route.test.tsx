import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mapResponse, renderApp } from '@/app/testing'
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

const MAP = mapResponse({
  xpm: 4,
  map: {
    name: 'Запись к врачу',
    modality: 'как есть',
    status: 'stable',
    system: 'Запись и приём пациентов',
    authors: ['Аналитик проекта'],
  },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  channels: [{ id: 'mail', name: 'Почта' }],
  nodes: [{ id: '1', type: 'point', lane: 'p', name: 'Выбор врача' }],
  legend: [{ sign: '₽', meaning: 'платная услуга' }],
})

beforeEach(() => {
  const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })
  server.use(
    http.get(`/api/projects/${clinic?.id ?? ''}/maps/zapis-k-vrachu`, () => HttpResponse.json(MAP)),
  )
})

async function open(path: string) {
  const user = userEvent.setup()
  const { router, container } = renderApp(path)
  await screen.findByRole('region', { name: 'Запись к врачу' }, { timeout: 10_000 })
  return { user, container, path: () => decodeURI(router.state.location.pathname) }
}

const tool = (name: string) =>
  within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('button', { name })

const sign = (name: string) =>
  within(screen.getByRole('region', { name: 'Запись к врачу' })).getByRole('button', { name })

describe('виды справа над картой', () => {
  it('иконки островка открывают описание карты и легенду, карта остаётся на месте', async () => {
    const { user, container } = await open(CLINIC)
    const canvas = screen.getByRole('region', { name: 'Запись к врачу' })

    await user.click(tool('Описание карты'))
    const summary = within(screen.getByRole('complementary', { name: 'Описание карты' }))
    expect(summary.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeVisible()
    expect(summary.queryByText('устойчивая')).not.toBeInTheDocument()
    expect(summary.getByText('Текущая — устойчивая')).toBeVisible()
    await expectNoA11yViolations(container)

    await user.click(tool('Легенда'))
    const legend = within(screen.getByRole('complementary', { name: 'Легенда' }))
    expect(legend.getByText('канал точки')).toBeVisible()
    expect(legend.getByText('временная плашка')).toBeVisible()
    expect(legend.getByText('платная услуга')).toBeVisible()
    expect(screen.getByRole('region', { name: 'Запись к врачу' })).toBe(canvas)
    await expectNoA11yViolations(container)
  })

  it('табличка паспорта на карте открывает описание, как иконка островка', async () => {
    const { user } = await open(CLINIC)

    await user.click(sign('Описание карты'))
    const summary = within(screen.getByRole('complementary', { name: 'Описание карты' }))
    expect(summary.getByRole('heading', { level: 3, name: 'Запись к врачу' })).toBeVisible()
    expect(tool('Описание карты')).toHaveAttribute('aria-expanded', 'true')
  })

  it('выбор знака показывает его панель вместо вида, и выбранного тоже', async () => {
    const { user, path } = await open(CLINIC)

    await user.click(tool('Описание карты'))
    await user.click(sign('Выбор врача, 1'))
    await waitFor(() => expect(path()).toBe(`${CLINIC}/elements/point-1`))
    expect(await screen.findByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Описание карты' })).not.toBeInTheDocument()
    expect(tool('Описание карты')).toHaveAttribute('aria-expanded', 'false')

    await user.click(tool('Легенда'))
    expect(screen.queryByRole('complementary', { name: 'Элемент карты' })).not.toBeInTheDocument()
    await user.click(sign('Выбор врача, 1'))
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Легенда' })).not.toBeInTheDocument()
  })

  it('Esc на карте сначала закрывает вид — выбор остаётся, — потом снимает выбор', async () => {
    const { user, path } = await open(`${CLINIC}/elements/point-1`)
    await screen.findByRole('complementary', { name: 'Элемент карты' })

    await user.click(tool('Легенда'))
    expect(screen.getByRole('complementary', { name: 'Легенда' })).toBeInTheDocument()
    // Клавиши холста слушает окно карты, островок стоит рядом с ним.
    act(() => screen.getByRole('region', { name: 'Запись к врачу' }).focus())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Легенда' })).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Элемент карты' })).toBeInTheDocument()
    expect(path()).toBe(`${CLINIC}/elements/point-1`)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(path()).toBe(CLINIC))
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
