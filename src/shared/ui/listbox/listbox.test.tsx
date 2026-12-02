import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Listbox } from './listbox'
import type { ListboxOption } from './option'

type Lane = 'patient' | 'admin' | 'doctor' | 'lab'

const LANES: ListboxOption<Lane>[] = [
  { value: 'patient', label: 'Пациент' },
  { value: 'admin', label: 'Администратор', disabled: true },
  { value: 'doctor', label: 'Врач' },
  { value: 'lab', label: 'Лаборатория' },
]

const option = (name: string) => screen.getByRole('option', { name })

describe('Listbox', () => {
  it('один выбор: выбранный пункт отмечен, нажатие выбирает другой', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <Listbox label="Дорожки" options={LANES} value={['doctor']} onChange={onChange} />,
    )

    expect(screen.getByRole('listbox', { name: 'Дорожки' })).not.toHaveAttribute(
      'aria-multiselectable',
    )
    expect(option('Врач')).toHaveAttribute('aria-selected', 'true')
    expect(option('Пациент')).toHaveAttribute('aria-selected', 'false')

    await user.click(option('Пациент'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['patient'])
    await expectNoA11yViolations(container)
  })

  it('клавиатура: Tab — на выбранный пункт, стрелки обходят недоступный, пробел и Enter выбирают', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Listbox label="Дорожки" options={LANES} value={['doctor']} onChange={onChange} />)

    await user.tab()
    expect(option('Врач')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(option('Пациент')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(option('Врач')).toHaveFocus()
    await user.keyboard('{End}')
    expect(option('Лаборатория')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(option('Пациент')).toHaveFocus()

    await user.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(['patient'])
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith(['doctor'])
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('несколько: нажатие ставит и снимает отметку, остальные остаются', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <Listbox label="Дорожки" options={LANES} value={['patient']} onChange={onChange} multiple />,
    )

    expect(screen.getByRole('listbox', { name: 'Дорожки' })).toHaveAttribute(
      'aria-multiselectable',
      'true',
    )
    await user.click(option('Врач'))
    expect(onChange).toHaveBeenLastCalledWith(['patient', 'doctor'])
    await user.click(option('Пациент'))
    expect(onChange).toHaveBeenLastCalledWith([])
    await expectNoA11yViolations(container)
  })

  it('недоступный пункт не выбирается', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Listbox label="Дорожки" options={LANES} value={[]} onChange={onChange} />)

    expect(option('Администратор')).toHaveAttribute('aria-disabled', 'true')
    await user.click(option('Администратор'))
    await user.keyboard(' ')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('недоступный список: Tab его минует, нажатие не выбирает', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <>
        <Listbox label="Дорожки" options={LANES} value={['doctor']} onChange={onChange} disabled />
        <button type="button">Дальше</button>
      </>,
    )

    expect(screen.getByRole('listbox', { name: 'Дорожки' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(option('Врач')).toHaveAttribute('aria-disabled', 'true')
    await user.tab()
    expect(screen.getByRole('button', { name: 'Дальше' })).toHaveFocus()
    await user.click(option('Пациент'))
    await user.keyboard('{ArrowDown} ')
    expect(onChange).not.toHaveBeenCalled()
    await expectNoA11yViolations(container)
  })
})
