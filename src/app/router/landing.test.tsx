import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, setupSmallMap } from '@/app/testing'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')
setupSmallMap()

const GUIDE = '/projects/stit-core/maps/kak-rabotat'
const MAP = '/projects/clinic/maps/zapis-k-vrachu'

async function signIn() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Почта'), 'me@example.com')
  await user.type(screen.getByLabelText('Пароль'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Войти' }))
}

// Хранилище оболочки одно на файл: тесты идут по порядку — сначала карт ещё не открывали.
describe('куда ведёт вход без адреса возврата', () => {
  it('браузер не помнит карты, а карты по умолчанию нет — к «Проектам»', async () => {
    setScenario('populated', { signedIn: false })
    db.map.update({ where: { map: { equals: 'kak-rabotat' } }, data: { default: false } })

    const { router } = renderApp('/')
    await screen.findByRole('heading', { level: 1, name: 'Вход' })
    expect(router.state.location.href).toBe('/login')

    await signIn()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Проекты заказчиков' }),
    ).toBeInTheDocument()
    expect(router.state.location.href).toBe('/')
  })

  it('браузер не помнит карты — к карте по умолчанию «Как работать со stit-core»', async () => {
    setScenario('populated', { signedIn: false })

    const { router } = renderApp('/')
    await signIn()

    expect(
      await screen.findByRole('region', { name: 'Как работать со stit-core' }),
    ).toBeInTheDocument()
    expect(router.state.location.href).toBe(GUIDE)
  })

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'learning'])(
    'адрес возврата %s — не адрес кабинета: как без него, к последней карте',
    async (target) => {
      setScenario('populated', { signedIn: false })

      const { router } = renderApp(`/login?redirect=${encodeURIComponent(target)}`)
      await signIn()

      await screen.findByRole('region', { name: 'Как работать со stit-core' })
      expect(router.state.location.href).toBe(GUIDE)
    },
  )

  it('открывали карту — после входа она, а не карта по умолчанию', async () => {
    const view = renderApp(MAP)
    await screen.findByRole('region', { name: 'Запись к врачу' })
    view.unmount()

    setScenario('populated', { signedIn: false })
    const { router } = renderApp('/')
    await signIn()

    await screen.findByRole('region', { name: 'Запись к врачу' })
    expect(router.state.location.href).toBe(MAP)
  })
})
