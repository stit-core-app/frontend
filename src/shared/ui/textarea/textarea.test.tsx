import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Field } from '@/shared/ui/field'
import { Textarea } from './textarea'

describe('Textarea', () => {
  it('многострочное поле: имя от Field, ввод с переносами уходит наружу', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <Field label="Комментарий">
        {(control) => <Textarea {...control} onChange={onChange} />}
      </Field>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Комментарий' })
    expect(textarea.tagName).toBe('TEXTAREA')
    await user.type(textarea, 'Звонок{Enter}Запись')
    expect(textarea).toHaveValue('Звонок\nЗапись')
    expect(onChange).toHaveBeenCalled()
    await expectNoA11yViolations(container)
  })

  it('ошибка от Field — у самого поля и в его описании', () => {
    render(
      <Field label="Комментарий" error="Напишите комментарий">
        {(control) => <Textarea {...control} />}
      </Field>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Комментарий' })
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea).toHaveAccessibleDescription('Напишите комментарий')
  })
})
