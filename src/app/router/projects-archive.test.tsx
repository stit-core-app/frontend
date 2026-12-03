import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import {
  db,
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('populated')

const STATE = '/api/projects/:id/state'
const MENU = 'Действия с проектом «Здоровье»'

beforeEach(() => {
  db.project.create({
    id: 'id-zdorovie',
    org: 'zdorovie',
    name: 'Здоровье',
    origin: 'connected',
    state: 'active',
  })
})

async function archive() {
  const user = userEvent.setup()
  const view = renderApp('/')
  await screen.findByRole('link', { name: /^Здоровье/ })
  await user.click(screen.getByRole('button', { name: MENU }))
  await user.click(screen.getByRole('menuitem', { name: 'Архивировать' }))
  return { user, ...view }
}

describe('архив проекта заказчика', () => {
  it('«⋯» — только у проекта заказчика; «Архивировать» — уведомление и вкладки, в архиве — «Вернуть из архива»', async () => {
    const { user, baseElement } = await archive()

    expect(await screen.findByText('Проект «Здоровье» в архиве')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^Действия с проектом/ })).toHaveLength(0)
    expect(screen.getByRole('tab', { name: 'В работе' })).toHaveAttribute('aria-selected', 'true')
    await expectNoA11yViolations(baseElement)

    await user.click(screen.getByRole('tab', { name: 'В архиве' }))
    expect(await screen.findByRole('link', { name: /^Здоровье/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: MENU }))
    expect(screen.getByRole('menuitem', { name: 'Вернуть из архива' })).toBeInTheDocument()
    // Уведомление архива живёт до закрытия — закрываем, чтобы не досталось следующему тесту.
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
  })

  it('«Вернуть из архива» в уведомлении — проект снова в работе, вкладок больше нет', async () => {
    const { user } = await archive()
    await screen.findByText('Проект «Здоровье» в архиве')

    await user.click(screen.getByRole('button', { name: 'Вернуть из архива' }))

    expect(await screen.findByText('Проект «Здоровье» вернули из архива')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('tab')).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /^Здоровье/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
  })

  it('не записал кабинет архив — сообщение над списком, проект на месте; «Повторить» записывает', async () => {
    server.use(http.post(STATE, () => new HttpResponse(null, { status: 503 }), { once: true }))
    const { user } = await archive()

    expect(
      await screen.findByText('Кабинет не перенёс проект в архив — повторите'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Здоровье/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await screen.findByText('Проект «Здоровье» в архиве')).toBeInTheDocument()
    expect(
      screen.queryByText('Кабинет не перенёс проект в архив — повторите'),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
  })
})
