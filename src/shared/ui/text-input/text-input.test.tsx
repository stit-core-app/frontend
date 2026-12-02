import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { TextInput } from './text-input'

describe('TextInput', () => {
  it('в покое — одна нижняя линия, наведение её усиливает; ввод уходит наружу', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(<TextInput aria-label="Имя роли" onChange={onChange} />)
    const input = screen.getByRole('textbox', { name: 'Имя роли' })

    expect(input).toHaveClass(
      'h-control',
      'border-transparent',
      'border-b-strong',
      'hover:border-b-strong-hover',
    )
    expect(input).toHaveClass('text-body', 'text-primary')
    expect(input).not.toHaveClass('border-emphasis')
    await user.type(input, 'Регистратор')
    expect(onChange).toHaveBeenCalledTimes('Регистратор'.length)
    expect(input).toHaveValue('Регистратор')
    await expectNoA11yViolations(container)
  })

  it.each([true, 'true'] as const)(
    'ошибка (aria-invalid=%j) — рамка по кругу вместо линии',
    (invalid) => {
      render(<TextInput aria-label="Имя роли" aria-invalid={invalid} />)

      const input = screen.getByRole('textbox', { name: 'Имя роли' })
      expect(input).toHaveClass('border-2', 'border-emphasis', 'rounded-control')
      expect(input).not.toHaveClass('border-b-strong')
    },
  )

  it('недоступное — тихая линия и текст, наведения нет', () => {
    render(<TextInput aria-label="Проект" defaultValue="Клиника" disabled />)

    const input = screen.getByRole('textbox', { name: 'Проект' })
    expect(input).toHaveClass('border-b-subtle', 'text-disabled')
    expect(input).not.toHaveClass('hover:border-b-strong-hover')
  })

  it('только чтение — тихая линия, текст вторичный', () => {
    render(<TextInput aria-label="Проект" defaultValue="Клиника" readOnly />)

    const input = screen.getByRole('textbox', { name: 'Проект' })
    expect(input).toHaveClass('border-b-subtle', 'text-secondary')
    expect(input).not.toHaveClass('hover:border-b-strong-hover')
  })
})
