import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Popover } from './popover'

describe('Popover', () => {
  it('закрытый лист в дереве, но скрыт от чтеца и недоступен', () => {
    render(
      <Popover open={false} placement="below" aria-label="Подсказка дорожки">
        <button type="button">Пациент</button>
      </Popover>,
    )

    expect(screen.queryByRole('button', { name: 'Пациент' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { hidden: true, name: 'Пациент' })).toBeInTheDocument()
    expect(screen.getByLabelText('Подсказка дорожки')).toHaveAttribute('inert')
  })

  it('открытый лист виден и доступен', async () => {
    const { container } = render(
      <Popover open placement="right-end" aria-label="Подсказка дорожки">
        <button type="button">Пациент</button>
      </Popover>,
    )

    expect(screen.getByRole('button', { name: 'Пациент' })).toBeInTheDocument()
    expect(screen.getByLabelText('Подсказка дорожки')).not.toHaveAttribute('inert')
    await expectNoA11yViolations(container)
  })
})
