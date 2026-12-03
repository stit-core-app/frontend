import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import { db, HttpResponse, http, server, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'
// Отметка загрузки карты из файлов в сценарии: с ней правка проходит ворота записи.
const LOAD = '2026-11-29T10:00:00Z'

const mapPath = () => {
  const id = db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
  return `/api/projects/${id}/maps/zapis-k-vrachu`
}

const rename = (value: string, seen: number) =>
  fetch(`${mapPath()}/changes`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value,
      expected_version: seen,
      seen_load: LOAD,
      request_id: crypto.randomUUID(),
    }),
  })

// Столкновение 10: на карте «А» (8), потом «В» (9); «Б» пришла с вида 7, где точка была «Хочу к врачу!».
async function collide() {
  await rename('А', 7)
  await rename('В', 8)
  await rename('Б', 7)
}

const panel = () =>
  screen.findByRole('complementary', { name: 'Элемент карты' }, { timeout: 10_000 })

const KEPT = 'Оставлена действующая, пришедшая отклонена'

const region = async () =>
  within(await panel()).findByRole('region', { name: 'Две правки в одном месте' })

describe('столкновение в панели элемента', () => {
  it('у точки столкновения — «Было», действующая и пришедшая; «Подтвердить пришедшую» ставит её на карту', {
    timeout: 20_000,
  }, async () => {
    await collide()
    const user = userEvent.setup()
    renderApp(`${CLINIC}/elements/point-1`)
    const collision = within(await region())

    expect(collision.getByRole('definition')).toHaveTextContent('Хочу к врачу!')
    expect(collision.getByRole('group', { name: 'Действующая' })).toHaveTextContent('В')
    expect(collision.getByRole('group', { name: 'Пришедшая' })).toHaveTextContent('Б')

    await user.click(collision.getByRole('button', { name: 'Подтвердить пришедшую' }))

    expect(await collision.findByText('Оставлена пришедшая')).toBeInTheDocument()
    // Уведомление — только об отклонённой: пришедшая встала на карту, её видно и так.
    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
    expect(
      await within(await panel()).findByRole('heading', { level: 2, name: 'Б' }),
    ).toBeInTheDocument()
    // Карта пришла заново, столкновения среди неразобранных нет, а итог ответа стоит на месте.
    const answered = within(
      within(await panel()).getByRole('region', { name: 'Две правки в одном месте' }),
    )
    expect(answered.getByRole('status')).toHaveTextContent('Оставлена пришедшая')
    expect(answered.queryByRole('button')).not.toBeInTheDocument()
  })

  it('«Подтвердить действующую» — на карте остаётся действующая, уведомление об отклонённой', {
    timeout: 20_000,
  }, async () => {
    await collide()
    const user = userEvent.setup()
    renderApp(`${CLINIC}/elements/point-1`)
    const collision = within(await region())

    expect(screen.queryByText(KEPT)).not.toBeInTheDocument()
    await user.click(collision.getByRole('button', { name: 'Подтвердить действующую' }))

    expect(await collision.findByText('Оставлена действующая')).toBeInTheDocument()
    expect(await screen.findByText(KEPT)).toBeInTheDocument()
    expect(within(await panel()).getByRole('heading', { level: 2, name: 'В' })).toBeInTheDocument()
  })

  it('ответ не записан — ошибка над выбором и «Повторить» тем же выбором', {
    timeout: 20_000,
  }, async () => {
    await collide()
    server.use(
      http.post(
        '/api/projects/:id/maps/:map/changes/:n/decision',
        () => HttpResponse.json(null, { status: 500 }),
        { once: true },
      ),
    )
    const user = userEvent.setup()
    renderApp(`${CLINIC}/elements/point-1`)
    const collision = within(await region())

    await user.click(collision.getByRole('button', { name: 'Подтвердить пришедшую' }))

    const alert = await within(await panel()).findByRole('alert')
    expect(alert).toHaveTextContent(
      'Кабинет не записал правку, но введённое не пропало — повторите',
    )
    expect(collision.getByRole('status')).toHaveTextContent(
      'Подтвердите одну правку: останется она',
    )

    await user.click(within(alert).getByRole('button', { name: 'Повторить' }))

    expect(await collision.findByText('Оставлена пришедшая')).toBeInTheDocument()
    await waitFor(() => expect(alert).not.toBeInTheDocument())
  })

  it('у элемента без столкновения выбора нет', { timeout: 20_000 }, async () => {
    await collide()
    renderApp(`${CLINIC}/elements/point-2`)

    expect(
      within(await panel()).queryByRole('region', { name: 'Две правки в одном месте' }),
    ).not.toBeInTheDocument()
  })
})
