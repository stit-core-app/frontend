import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Skeleton } from './skeleton'

// Плашки заготовки — в блоке, скрытом от чтеца: слышно только слово статуса рядом.
function plates(html: string): number {
  const hidden = /<div aria-hidden="true"[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? ''
  return hidden.match(/<span /g)?.length ?? 0
}

describe('Skeleton', () => {
  it('плашки скрыты от чтеца, слово статуса — рядом; по умолчанию три строки', async () => {
    const { container } = render(<Skeleton label="Карты открываются" />)

    expect(screen.getByRole('status')).toHaveTextContent(/^Карты открываются$/)
    expect(plates(container.innerHTML)).toBe(3)
    await expectNoA11yViolations(container)
  })

  it.each([
    [5, false, 5],
    [5, true, 6],
    [1, false, 1],
  ] as const)('строк — %i, заголовок — %s: плашек %i', (lines, title, count) => {
    const { container } = render(
      <Skeleton label="Элемент открывается" lines={lines} title={title} />,
    )

    expect(plates(container.innerHTML)).toBe(count)
  })
})
