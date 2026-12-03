import { act, render, screen } from '@testing-library/react'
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
    await expectNoA11yViolations(container)
  })

  it('без подсказки и ошибки описания у поля нет', () => {
    render(<Field label="Проект">{(control) => <TextInput {...control} />}</Field>)

    expect(screen.getByRole('textbox', { name: 'Проект' })).not.toHaveAttribute('aria-describedby')
  })

  it('ошибка встаёт на место подсказки: значок скрыт от чтеца, поле помечено', async () => {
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
    expect(error.innerHTML).toMatch(/^<svg [^>]*aria-hidden="true"/)
    expect(error).toHaveTextContent(/^Укажите название процесса$/)
    await expectNoA11yViolations(container)
  })

  it('недоступное поле — подпись и подсказка остаются у поля', () => {
    render(
      <Field label="Проект" hint="Проект карты меняют при переносе" disabled>
        {(control) => <TextInput {...control} defaultValue="Клиника" disabled />}
      </Field>,
    )

    const input = screen.getByRole('textbox', { name: 'Проект' })
    expect(input).toBeDisabled()
    expect(input).toHaveAccessibleDescription('Проект карты меняют при переносе')
  })

  describe('счётчик знаков', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    const field = (count: number, error?: string) => (
      <Field label="Цель картирования" error={error} counter={{ count, max: 300 }}>
        {(control) => <TextInput {...control} />}
      </Field>
    )
    const shown = (text: string) => screen.queryByText(text, { selector: '[aria-hidden="true"]' })

    it('до 80 % предела счётчика нет и чтец после паузы ничего не слышит', () => {
      vi.useFakeTimers()
      render(field(239))

      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(shown('239 из 300')).not.toBeInTheDocument()
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
    })

    it('от 80 % — «240 из 300» под полем; чтецу — после секунды без ввода, а не на каждый знак', () => {
      vi.useFakeTimers()
      const { rerender } = render(field(240))
      const live = screen.getByRole('status')

      expect(shown('240 из 300')).toBeInTheDocument()
      act(() => {
        vi.advanceTimersByTime(999)
      })
      expect(live).toBeEmptyDOMElement()
      rerender(field(241))
      act(() => {
        vi.advanceTimersByTime(999)
      })
      expect(live).toBeEmptyDOMElement()
      act(() => {
        vi.advanceTimersByTime(1)
      })

      expect(live).toHaveTextContent(/^241 из 300$/)
    })

    it('сверх предела — ошибка поля и рядом счётчик', async () => {
      const { container } = render(field(301, 'Сократите до 300 знаков'))

      const input = screen.getByRole('textbox', { name: 'Цель картирования' })
      expect(input).toHaveAccessibleDescription('Сократите до 300 знаков')
      expect(shown('301 из 300')).toBeInTheDocument()
      await expectNoA11yViolations(container)
    })
  })
})
