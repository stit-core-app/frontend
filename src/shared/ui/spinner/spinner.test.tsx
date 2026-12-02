import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Spinner } from './spinner'

describe('Spinner', () => {
  it('объявляет слово статуса, кольцо чтецу не слышно', async () => {
    const { container } = render(<Spinner label="Правка записывается" />)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent(/^Правка записывается$/)
    expect(status.innerHTML).toMatch(/^<span aria-hidden="true"/)
    await expectNoA11yViolations(container)
  })
})
