import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations, renderWithProviders } from '@/shared/lib/testing'
import { TextLink } from './link'

describe('TextLink', () => {
  it('ссылка ведёт по адресу кабинета: имя — куда, нажатие — переход', async () => {
    const user = userEvent.setup()
    const { container, router } = renderWithProviders(
      <TextLink to="/learning">База знаний</TextLink>,
      { stubs: ['/learning'] },
    )

    const link = await screen.findByRole('link', { name: 'База знаний' })
    expect(link).toHaveAttribute('href', '/learning')
    await expectNoA11yViolations(container)

    await user.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/learning'))
  })
})
