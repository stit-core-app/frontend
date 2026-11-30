import { render, screen } from '@testing-library/react'
import { ScreenStub } from './screen-stub'

describe('ScreenStub', () => {
  it('называет экран и говорит, что его пока нет', () => {
    render(<ScreenStub title="Файлы карты" />)

    expect(screen.getByRole('heading', { level: 1, name: 'Файлы карты' })).toBeInTheDocument()
    expect(screen.getByText('Этого экрана пока нет')).toBeInTheDocument()
  })
})
