import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { TextInput } from '@/shared/ui/text-input'
import { Field } from './field'

describe('Field', () => {
  it('подпись называет поле, подсказка его описывает', async () => {
    const { container } = render(
      <Field label="Название процесса" hint="До 80 знаков">
        {(control) => <TextInput {...control} defaultValue="Запись к врачу" />}
      </Field>,
    )

    const input = screen.getByRole('textbox', { name: 'Название процесса' })
    expect(input).toHaveAccessibleDescription('До 80 знаков')
    expect(input).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText('Название процесса')).toHaveClass('text-caption', 'text-secondary')
    await expectNoA11yViolations(container)
  })

  it('без подсказки и ошибки описания у поля нет', () => {
    render(<Field label="Проект">{(control) => <TextInput {...control} />}</Field>)

    expect(screen.getByRole('textbox', { name: 'Проект' })).not.toHaveAttribute('aria-describedby')
  })

  it('ошибка встаёт на место подсказки: значок и текст тушью, поле помечено', async () => {
    const { container } = render(
      <Field label="Название процесса" hint="До 80 знаков" error="Укажите название процесса">
        {(control) => <TextInput {...control} />}
      </Field>,
    )

    const input = screen.getByRole('textbox', { name: 'Название процесса' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Укажите название процесса')
    expect(screen.queryByText('До 80 знаков')).not.toBeInTheDocument()
    const error = screen.getByText('Укажите название процесса')
    expect(error).toHaveClass('text-caption', 'text-primary')
    expect(error.innerHTML).toMatch(/^<svg [^>]*aria-hidden="true"/)
    expect(error).toHaveTextContent(/^Укажите название процесса$/)
    await expectNoA11yViolations(container)
  })

  it('недоступное поле — подпись и подсказка тише', () => {
    render(
      <Field label="Проект" hint="Проект карты меняют при переносе" disabled>
        {(control) => <TextInput {...control} defaultValue="Клиника" disabled />}
      </Field>,
    )

    expect(screen.getByText('Проект')).toHaveClass('text-disabled')
    expect(screen.getByText('Проект карты меняют при переносе')).toHaveClass('text-disabled')
    expect(screen.getByRole('textbox', { name: 'Проект' })).toBeDisabled()
  })
})
