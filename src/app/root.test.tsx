import { render, screen } from '@testing-library/react'
import { initI18n } from '@/shared/i18n'
import { setupMockApi } from '@/shared/lib/testing'
import { App } from './root'

setupMockApi('populated')

describe('App', () => {
  it('собирает провайдеры и роутер: гость на главной видит заголовок и вход', async () => {
    await initI18n()

    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'SPA' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Войти' })).toBeInTheDocument()
  })
})
