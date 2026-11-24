import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n } from '@/shared/i18n'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { useThemeEffect } from '../lib/use-theme-effect'
import { useThemeStore } from '../model/store'
import { ThemeSwitcher } from './theme-switcher'

// Переключатель вместе с эффектом, как в app-shell: результат виден на <html> и в i18n.
function Harness() {
  useThemeEffect()
  return <ThemeSwitcher />
}

beforeEach(() => {
  localStorage.clear()
  useThemeStore.setState({ scheme: 'light', locale: 'ru' })
})

describe('ThemeSwitcher', () => {
  it('кнопка переключает схему туда и обратно: data-scheme на <html>', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const toggle = screen.getByRole('button', { name: 'Переключить тему' })
    expect(document.documentElement.dataset.scheme).toBe('light')

    await user.click(toggle)
    expect(document.documentElement.dataset.scheme).toBe('dark')
    expect(useThemeStore.getState().scheme).toBe('dark')

    await user.click(toggle)
    expect(document.documentElement.dataset.scheme).toBe('light')
  })

  it('выбор языка активирует локаль', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await waitFor(() => expect(i18n.locale).toBe('ru'))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Язык интерфейса' }), 'en')

    expect(useThemeStore.getState().locale).toBe('en')
    await waitFor(() => expect(i18n.locale).toBe('en'))
  })

  it('не имеет axe-нарушений', async () => {
    const { container } = render(<Harness />)
    await expectNoA11yViolations(container)
  })
})
