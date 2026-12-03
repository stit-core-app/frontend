import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Field } from '@/shared/ui/field'
import type { ListboxOption } from '@/shared/ui/listbox'
import { Combobox } from './combobox'

type Lane = 'patient' | 'admin' | 'doctor' | 'lab'

const LANES: ListboxOption<Lane>[] = [
  { value: 'patient', label: 'Пациент' },
  { value: 'admin', label: 'Администратор', disabled: true },
  { value: 'doctor', label: 'Врач' },
  { value: 'lab', label: 'Лаборатория' },
]

interface LaneComboboxProps {
  initial?: Lane
  onChange?: (value: Lane) => void
  // Поле необязательное: выбор можно снять.
  clearable?: boolean
  error?: string
  disabled?: boolean
}

function LaneCombobox({
  initial,
  onChange = vi.fn(),
  clearable = false,
  error,
  disabled = false,
}: LaneComboboxProps) {
  const [value, setValue] = useState(initial)
  return (
    <Field label="Дорожка" error={error} disabled={disabled}>
      {(control) => (
        <Combobox
          {...control}
          label="Дорожка"
          options={LANES}
          value={value}
          onChange={(lane) => {
            setValue(lane)
            onChange(lane)
          }}
          onClear={clearable ? () => setValue(undefined) : undefined}
          empty="Ничего не найдено"
          placeholder="Найдите дорожку"
          disabled={disabled}
        />
      )}
    </Field>
  )
}

const field = () => screen.getByRole('combobox', { name: 'Дорожка' })
const option = (name: string) => screen.getByRole('option', { name })

describe('Combobox', () => {
  it('ввод открывает подсказки по совпадению, совпадение выделено в имени пункта', async () => {
    const user = userEvent.setup()
    const { container } = render(<LaneCombobox />)

    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).toHaveAttribute('placeholder', 'Найдите дорожку')
    await user.type(field(), 'ла')
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(within(option('Лаборатория')).getByText('Ла')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('пусто по вводу — строка статуса; Escape закрывает, введённое остаётся, ввод открывает снова', async () => {
    const user = userEvent.setup()
    render(<LaneCombobox />)

    await user.type(field(), 'хирург')
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByRole('status')).toHaveTextContent('Ничего не найдено')
    await user.keyboard('{Escape}')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).toHaveValue('хирург')
    await user.keyboard('{Backspace}')
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    expect(field()).toHaveValue('хирур')
  })

  it('стрелки ведут по подсказкам мимо недоступной, Enter выбирает: в поле — имя выбранного', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneCombobox initial="doctor" onChange={onChange} />)

    expect(field()).toHaveValue('Врач')
    await user.click(field())
    expect(screen.getAllByRole('option')).toHaveLength(4)
    expect(option('Врач')).toHaveAttribute('aria-selected', 'true')
    expect(field()).not.toHaveAttribute('aria-activedescendant')
    await user.keyboard('{ArrowDown}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Врач').id)
    await user.keyboard('{ArrowUp}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Пациент').id)
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith('patient')
    expect(field()).toHaveValue('Пациент')
    expect(field()).toHaveAttribute('aria-expanded', 'false')
  })

  it('нажатие на подсказку выбирает её, фокус остаётся в поле, введённое уступает имени', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneCombobox onChange={onChange} />)

    await user.type(field(), 'вр')
    await user.keyboard('{ArrowDown}')
    expect(field()).toHaveAttribute('aria-activedescendant', option('Врач').id)
    await user.click(option('Врач'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('doctor')
    expect(field()).toHaveValue('Врач')
    expect(field()).toHaveFocus()
    await user.click(screen.getByRole('combobox', { name: 'Дорожка' }))
    expect(screen.getAllByRole('option')).toHaveLength(4)
  })

  it('Enter без отмеченного пункта не выбирает, Tab и уход фокуса закрывают без потери введённого', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <>
        <LaneCombobox onChange={onChange} />
        <button type="button">Дальше</button>
      </>,
    )

    await user.type(field(), 'Вр{Enter}')
    expect(field()).toHaveAttribute('aria-expanded', 'true')
    await user.tab()
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).toHaveValue('Вр')
    expect(screen.getByRole('button', { name: 'Дальше' })).toHaveFocus()

    await user.type(field(), 'а')
    await user.click(screen.getByRole('button', { name: 'Дальше' }))
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(field()).toHaveValue('Вра')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ошибка Field — у самого поля, недоступное поле не принимает ввод', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<LaneCombobox error="Выберите дорожку этой карты" />)

    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription('Выберите дорожку этой карты')
    unmount()

    render(<LaneCombobox initial="lab" disabled />)
    expect(field()).toBeDisabled()
    await user.type(field(), 'вр')
    expect(field()).toHaveValue('Лаборатория')
  })
  it('необязательное поле: выбранный пункт ещё раз снимает выбор, стёртый ввод — тоже', async () => {
    const user = userEvent.setup()
    render(<LaneCombobox initial="doctor" clearable />)
    expect(field()).toHaveValue('Врач')

    await user.click(field())
    await user.click(option('Врач'))
    expect(field()).toHaveValue('')
    await user.click(field())
    expect(option('Врач')).toHaveAttribute('aria-selected', 'false')

    await user.click(option('Лаборатория'))
    expect(field()).toHaveValue('Лаборатория')
    await user.clear(field())
    await user.tab()
    await user.click(field())
    expect(option('Лаборатория')).toHaveAttribute('aria-selected', 'false')
  })

  it('поле без снятия: выбранный пункт ещё раз оставляет выбор, стёртый ввод выбор не снимает', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LaneCombobox initial="doctor" onChange={onChange} />)

    await user.click(field())
    await user.click(option('Врач'))
    expect(field()).toHaveValue('Врач')
    expect(onChange).toHaveBeenCalledWith('doctor')
    await user.clear(field())
    expect(option('Врач')).toHaveAttribute('aria-selected', 'true')
  })
})
