import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Field } from '@/shared/ui/field'
import { Textarea } from './textarea'

describe('Textarea', () => {
  it('многострочное поле с линией TextInput: от двух контролов, растёт с текстом, тянется вниз', async () => {
    const { container } = render(
      <Field label="Комментарий">{(control) => <Textarea {...control} />}</Field>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Комментарий' })
    expect(textarea.tagName).toBe('TEXTAREA')
    expect(textarea).toHaveClass('field-sizing-content', 'resize-y', 'py-2', 'border-b-strong')
    expect(textarea).not.toHaveClass('h-control')
    await expectNoA11yViolations(container)
  })

  it('ошибка — рамка по кругу, как у TextInput', () => {
    render(
      <Field label="Комментарий" error="Напишите комментарий">
        {(control) => <Textarea {...control} />}
      </Field>,
    )

    const textarea = screen.getByRole('textbox', { name: 'Комментарий' })
    expect(textarea).toHaveClass('border-2', 'border-emphasis')
    expect(textarea).toHaveAccessibleDescription('Напишите комментарий')
  })
})
