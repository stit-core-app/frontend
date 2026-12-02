import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { TextInput } from './text-input'

describe('TextInput', () => {
  it('ввод уходит наружу, свойства поля — у самого поля', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <TextInput aria-label="Имя роли" autoComplete="off" onChange={onChange} />,
    )
    const input = screen.getByRole('textbox', { name: 'Имя роли' })

    await user.type(input, 'Регистратор')
    expect(onChange).toHaveBeenCalledTimes('Регистратор'.length)
    expect(input).toHaveValue('Регистратор')
    expect(input).toHaveAttribute('autocomplete', 'off')
    await expectNoA11yViolations(container)
  })

  it('ошибка и её описание — у самого поля', () => {
    render(
      <>
        <TextInput aria-label="Имя роли" aria-invalid="true" aria-describedby="role-error" />
        <span id="role-error">Укажите имя роли</span>
      </>,
    )

    const input = screen.getByRole('textbox', { name: 'Имя роли' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Укажите имя роли')
  })

  it.each([
    ['недоступное', { disabled: true }],
    ['только чтение', { readOnly: true }],
  ] as const)('%s — значение не меняется', async (_, state) => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TextInput aria-label="Проект" defaultValue="Клиника" onChange={onChange} {...state} />)
    const input = screen.getByRole('textbox', { name: 'Проект' })

    await user.type(input, 'Пекарня')
    expect(input).toHaveValue('Клиника')
    expect(onChange).not.toHaveBeenCalled()
  })
})
