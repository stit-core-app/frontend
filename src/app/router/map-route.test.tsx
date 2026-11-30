import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/app/testing'
import {
  expectNoA11yViolations,
  HttpResponse,
  http,
  server,
  setScenario,
  setupMockApi,
} from '@/shared/lib/testing'

setupMockApi('authenticated')

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'
const API = '/api/v1/projects/:project/maps/:map'

const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

describe('страница карты', () => {
  it('гость уходит на вход', async () => {
    setScenario('populated')

    const { router } = renderApp(CLINIC)

    expect(await heading('Вход')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('открывает карту проекта: холст, знаки и панель вида; нажатие на знак его выбирает', async () => {
    const user = userEvent.setup()
    const { container } = renderApp(CLINIC)

    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Вся карта' })).toBeInTheDocument()
    const [sign] = screen.getAllByRole('button', { name: /, 1$/ })
    await user.click(sign as HTMLElement)
    expect(sign).toHaveAttribute('aria-pressed', 'true')
    await expectNoA11yViolations(container)
  })

  it('пока карта грузится, говорит об этом', async () => {
    const reply = Promise.withResolvers<void>()
    server.use(http.get(API, () => reply.promise.then(() => undefined)))

    renderApp(CLINIC)
    expect(await screen.findByText('Карта открывается')).toHaveAttribute('role', 'status')
    expect(await heading('Карта процесса')).toBeInTheDocument()

    reply.resolve()
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.queryByText('Карта открывается')).not.toBeInTheDocument()
  })

  it('карты с таким адресом нет — «Карта не найдена», без «Повторить»', async () => {
    const { container } = renderApp('/projects/clinic/maps/drugaya')

    expect(await heading('Карта не найдена')).toBeInTheDocument()
    expect(
      screen.getByText('Возможно, в адресе опечатка или карты нет в этом проекте'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it.each([
    ['сервер ответил кодом 500', () => new HttpResponse(null, { status: 500 })],
    [
      'данные карты не подходят под её схему',
      () => HttpResponse.json({ project: 'clinic', slug: 'zapis-k-vrachu', content: { xpm: 3 } }),
    ],
    ['нет связи с сервером', () => HttpResponse.error()],
  ])('не открылась: %s — причина и «Повторить»', async (reason, respond) => {
    const user = userEvent.setup()
    server.use(http.get(API, respond, { once: true }))
    const { container } = renderApp(CLINIC)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Кабинет не открыл карту: ${reason}. Проект и его карты на месте`,
    )
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('карта на экране остаётся, когда обновить её не вышло', async () => {
    const { queryClient } = renderApp(CLINIC)
    expect(await heading('Карта «Запись к врачу»')).toBeInTheDocument()
    server.use(http.get(API, () => new HttpResponse(null, { status: 500 })))

    await queryClient.refetchQueries({ queryKey: ['xpm-map'] })

    await waitFor(() =>
      expect(queryClient.getQueryState(['xpm-map', 'clinic', 'zapis-k-vrachu'])?.status).toBe(
        'error',
      ),
    )
    expect(screen.getByRole('region', { name: 'Запись к врачу' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
