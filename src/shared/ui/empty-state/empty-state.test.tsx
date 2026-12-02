import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { EmptyState } from './empty-state'

describe('EmptyState', () => {
  it('одна фраза, действия у области нет', async () => {
    const { container } = render(<EmptyState>В архиве карт нет</EmptyState>)

    expect(screen.getByText('В архиве карт нет')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('действие области — под фразой', async () => {
    const { container } = render(
      <EmptyState
        action={
          <button type="button" className="h-control">
            Показать карты в архиве
          </button>
        }
      >
        Все карты в архиве
      </EmptyState>,
    )

    const action = screen.getByRole('button', { name: 'Показать карты в архиве' })
    expect(screen.getByText('Все карты в архиве').compareDocumentPosition(action)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    await expectNoA11yViolations(container)
  })
})
