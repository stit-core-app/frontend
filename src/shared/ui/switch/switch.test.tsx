import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Switch } from './switch'

function Optional({ onChange }: { onChange: (next: boolean) => void }) {
  const [on, setOn] = useState(false)
  return (
    <Switch
      label="Опциональная"
      checked={on}
      onChange={(next) => {
        setOn(next)
        onChange(next)
      }}
    />
  )
}

describe('Switch', () => {
  it('переключатель с именем: включённый и выключенный — состояние для чтеца', async () => {
    const { container, rerender } = render(
      <Switch label="В разработке" checked onChange={vi.fn()} />,
    )
    expect(screen.getByRole('switch', { name: 'В разработке' })).toBeChecked()
    await expectNoA11yViolations(container)

    rerender(<Switch label="В разработке" checked={false} onChange={vi.fn()} />)
    expect(screen.getByRole('switch', { name: 'В разработке' })).not.toBeChecked()
  })

  it('нажатие и пробел отдают новое состояние', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Optional onChange={onChange} />)
    const optional = screen.getByRole('switch', { name: 'Опциональная' })

    await user.click(optional)
    expect(onChange).toHaveBeenLastCalledWith(true)
    expect(optional).toBeChecked()

    await user.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(false)
    expect(optional).not.toBeChecked()
  })
})
