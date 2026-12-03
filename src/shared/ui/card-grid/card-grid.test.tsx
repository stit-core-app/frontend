import { render, screen } from '@testing-library/react'
import { CardGrid, cardColumns } from './card-grid'

describe('CardGrid', () => {
  it('доля ширины — на число карточек, с промежутками между ними; не у́же 216 и трёх в ряд', () => {
    expect(cardColumns(3)).toBe(
      'repeat(auto-fill, minmax(min(100%, max(216px, min(var(--size-card-min), calc((100% - 2 * var(--space-lg) - 1px) / 3)), calc((100% - 2 * var(--space-lg) - 1px) / 3))), 1fr))',
    )
    expect(cardColumns(1)).toContain('calc((100% - 0 * var(--space-lg) - 1px) / 1)')
  })

  // Ширину колонок happy-dom не разбирает (min и max с var) — сетку по числу карточек судит дым по раскладке.
  it('карточки — списком; поля сетки — те, что дали, без них — без полей', () => {
    const { rerender } = render(
      <CardGrid count={2}>
        <li>Первая</li>
        <li>Вторая</li>
      </CardGrid>,
    )

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('list')).toHaveClass('m-0')

    rerender(
      <CardGrid count={2} className="mt-6 mb-0">
        <li>Первая</li>
      </CardGrid>,
    )
    expect(screen.getByRole('list')).toHaveClass('mt-6', 'mb-0')
    expect(screen.getByRole('list')).not.toHaveClass('m-0')
  })
})
