import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Field } from '@/shared/ui/field'
import type { ListboxOption } from '@/shared/ui/listbox'
import { Select } from './select'

type Lane = 'patient' | 'admin' | 'doctor' | 'lab'

const LANES: ListboxOption<Lane>[] = [
  { value: 'patient', label: 'Пациент' },
  { value: 'admin', label: 'Администратор', disabled: true },
  { value: 'doctor', label: 'Врач' },
  { value: 'lab', label: 'Лаборатория' },
]

interface LaneSelectProps {
  value: Lane | undefined
  onChange: (value: Lane) => void
  error?: string
  disabled?: boolean
}

function LaneSelect({ value, onChange, error, disabled = false }: LaneSelectProps) {
  return (
    <Field label="Дорожка" error={error} disabled={disabled}>
      {(control) => (
        <Select
          {...control}
          label="Дорожка"
          options={LANES}
          value={value}
          onChange={onChange}
          placeholder="Выберите дорожку"
          disabled={disabled}
        />
      )}
    </Field>
  )
}

const field = () => screen.getByRole('combobox', { name: 'Дорожка' })
const option = (name: string) => screen.getByRole('option', { name })

describe('Select', () => {
  it('поле с подписью Field: значение — текст поля, закрытый список скрыт от чтеца', async () => {
    const { container } = render(<LaneSelect value="patient" onChange={vi.fn()} />)

    expect(field()).toHaveTextContent('Пациент')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('нажатие открывает список, пункт выбирает и закрывает, фокус остаётся в поле', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(<LaneSelect value="patient" onChange={onChange} />)

    await user.click(field())
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('listbox', { name: 'Дорожка' })).toBeInTheDocument()
    expect(option('Пациент')).toHaveAttribute('aria-selected', 'true')
    expect(option('Врач')).toHaveAttribute('aria-selected', 'false')
    await expectNoA11yViolations(container)

    await user.click(option('Врач'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('doctor')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).toHaveFocus()
  })

  it('недоступный пункт нажатием не выбирается, список остаётся открытым', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneSelect value="patient" onChange={onChange} />)

    await user.click(field())
    expect(option('Администратор')).toHaveAttribute('aria-disabled', 'true')
    await user.click(option('Администратор'))
    expect(onChange).not.toHaveBeenCalled()
    expect(field()).toHaveAttribute('aria-expanded', 'true')
  })

  it('клавиатура: стрелка открывает на выбранном, стрелки обходят недоступный, Enter выбирает', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneSelect value="doctor" onChange={onChange} />)

    await user.tab()
    expect(field()).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Врач').id)
    await user.keyboard('{ArrowUp}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Пациент').id)
    await user.keyboard('{End}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Лаборатория').id)
    await user.keyboard('{Home}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Пациент').id)
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(onChange).toHaveBeenCalledExactlyOnceWith('lab')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).not.toHaveAttribute('aria-activedescendant')
  })

  it('Escape закрывает без выбора, Tab выбирает отмеченный и уводит фокус дальше', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <>
        <LaneSelect value="patient" onChange={onChange} />
        <button type="button">Дальше</button>
      </>,
    )

    await user.tab()
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Escape}')
    expect(onChange).not.toHaveBeenCalled()

    await user.keyboard('{ArrowDown}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Пациент').id)
    await user.keyboard('{ArrowDown}')
    await user.tab()
    expect(onChange).toHaveBeenCalledExactlyOnceWith('doctor')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Дальше' })).toHaveFocus()
  })

  it('пробел открывает список и выбирает пункт: список не открывается снова', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneSelect value="patient" onChange={onChange} />)

    await user.tab()
    await user.keyboard(' ')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Пациент').id)
    await user.keyboard('{ArrowDown} ')
    expect(onChange).toHaveBeenCalledExactlyOnceWith('doctor')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('без отмеченного пункта Enter, Tab, повторное нажатие и уход фокуса закрывают без выбора', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <>
        <LaneSelect value={undefined} onChange={onChange} />
        <button type="button">Дальше</button>
      </>,
    )
    const next = screen.getByRole('button', { name: 'Дальше' })

    expect(field()).toHaveTextContent('Выберите дорожку')
    await user.click(field())
    expect(field()).not.toHaveAttribute('aria-activedescendant')
    await user.keyboard('{Enter}')
    expect(field()).toHaveAttribute('aria-expanded', 'false')

    await user.click(field())
    await user.click(field())
    expect(field()).toHaveAttribute('aria-expanded', 'false')

    await user.click(field())
    await user.tab()
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(next).toHaveFocus()

    await user.click(field())
    await user.click(next)
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ошибка Field — у самого поля, недоступное поле не открывается', async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <LaneSelect value="patient" onChange={vi.fn()} error="Выберите дорожку этой карты" />,
    )

    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription('Выберите дорожку этой карты')
    unmount()

    render(<LaneSelect value="patient" onChange={vi.fn()} disabled />)
    expect(field()).toBeDisabled()
    await user.click(field())
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('плашка: значение — текстом плашки, без значения — подпись; список и выбор — как у поля', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container, rerender } = render(
      <div className="relative">
        <Select
          look="chip"
          aria-label="Дорожка"
          label="Дорожка"
          options={LANES}
          value={undefined}
          placeholder="Дорожка"
          onChange={onChange}
        />
      </div>,
    )
    expect(field()).toHaveTextContent('Дорожка')
    await expectNoA11yViolations(container)

    await user.click(field())
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    await user.click(option('Врач'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('doctor')
    expect(field()).toHaveFocus()

    rerender(
      <div className="relative">
        <Select
          look="chip"
          aria-label="Дорожка"
          label="Дорожка"
          options={LANES}
          value="doctor"
          onChange={onChange}
        />
      </div>,
    )
    expect(field()).toHaveTextContent('Врач')
  })
})
