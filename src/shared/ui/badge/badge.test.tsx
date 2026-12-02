import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Badge, Counter, counterText } from './badge'

describe('Badge', () => {
  it('слово плашкой, значок перед ним', async () => {
    const { container } = render(
      <p>
        <Badge icon={<svg data-testid="arrows" aria-hidden="true" />}>столкновение</Badge>
        <Badge muted>допущение</Badge>
      </p>,
    )

    expect(screen.getByText('столкновение')).toContainElement(screen.getByTestId('arrows'))
    expect(screen.getByText('допущение')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})

describe('Counter', () => {
  it('больше 99 — «99+»', () => {
    expect(counterText(1)).toBe('1')
    expect(counterText(99)).toBe('99')
    expect(counterText(100)).toBe('99+')
  })

  it('нуля нет', () => {
    const { container } = render(<Counter count={0} label="неразобранных: 0" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('в списке чтец слышит слово, а не голое число', async () => {
    const { container } = render(
      <p>
        Правки <Counter count={5} label="неразобранных: 5" />
      </p>,
    )

    expect(screen.getByText('неразобранных: 5')).toBeInTheDocument()
    expect(screen.getByText('5')).toHaveAttribute('aria-hidden', 'true')
    await expectNoA11yViolations(container)
  })

  it('в углу иконки число называет сама кнопка', () => {
    render(
      <button type="button" aria-label="Открытые комментарии: 120">
        <Counter count={120} corner />
      </button>,
    )

    expect(screen.getByText('99+')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button')).toHaveAccessibleName('Открытые комментарии: 120')
  })
})
