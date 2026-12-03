import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { RadioGroup } from './radio-group'

const OPTIONS = [
  { value: 'asis', label: 'Как есть', tip: 'Реальное положение дел' },
  { value: 'tobe', label: 'Как будет' },
] as const

function Modality({ error }: { error?: string }) {
  const [value, setValue] = useState<'asis' | 'tobe'>()
  return (
    <RadioGroup
      legend="Модальность"
      options={OPTIONS}
      value={value}
      onChange={setValue}
      error={error}
    />
  )
}

describe('RadioGroup', () => {
  it('без предвыбора; выбор — нажатием, стрелки ходят по вариантам', async () => {
    const user = userEvent.setup()
    const { container } = render(<Modality />)
    const group = screen.getByRole('group', { name: 'Модальность' })
    const asis = screen.getByRole('radio', { name: 'Как есть' })
    const tobe = screen.getByRole('radio', { name: 'Как будет' })
    expect(group).not.toHaveAccessibleDescription()
    expect(asis).not.toBeChecked()
    expect(tobe).not.toBeChecked()

    await user.click(asis)
    expect(asis).toBeChecked()
    await user.keyboard('{ArrowRight}')
    expect(tobe).toBeChecked()
    expect(asis).not.toBeChecked()
    await expectNoA11yViolations(container)
  })

  it('ошибка — под группой и в её описании, варианты помечены', async () => {
    const { container } = render(<Modality error="Выберите модальность" />)

    expect(screen.getByRole('group', { name: 'Модальность' })).toHaveAccessibleDescription(
      'Выберите модальность',
    )
    expect(screen.getByRole('radio', { name: 'Как есть' })).toHaveAttribute('aria-invalid', 'true')
    await expectNoA11yViolations(container)
  })
})
