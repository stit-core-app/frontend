import { render, screen } from '@testing-library/react'
import { initI18n } from '@/shared/i18n'
import { setupMockApi } from '@/shared/lib/testing'
import { App } from './root'

setupMockApi('populated', { signedIn: false })

describe('App', () => {
  it('собирает провайдеры и роутер: гость на главной попадает на вход', async () => {
    await initI18n()

    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Войти' })).toBeInTheDocument()
  })
})
