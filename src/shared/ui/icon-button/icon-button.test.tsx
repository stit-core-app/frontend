import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { CheckIcon } from '@/shared/ui/icon'
import { IconButton } from './icon-button'

describe('IconButton', () => {
  it('подсказка — имя кнопки, у недоступной — причина, которую дал вызов', () => {
    render(
      <>
        <IconButton label="Вся карта">
          <CheckIcon />
        </IconButton>
        <IconButton label="Отменить" disabled data-tip="Отменять пока нечего">
          <CheckIcon />
        </IconButton>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveAttribute(
      'data-tip',
      'Вся карта',
    )
    expect(screen.getByRole('button', { name: 'Отменить' })).toHaveAttribute(
      'data-tip',
      'Отменять пока нечего',
    )
  })

  it('имя — подпись действия, нажатие зовёт обработчик', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { container } = render(
      <IconButton label="Вся карта" onClick={onClick}>
        <CheckIcon />
      </IconButton>,
    )

    const button = screen.getByRole('button', { name: 'Вся карта' })
    expect(button).toHaveAttribute('type', 'button')
    await user.click(button)
    expect(onClick).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('недоступная остаётся в обходе Tab, но ни нажатие, ни Enter её не жмут', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { container } = render(
      <IconButton label="Ещё" size="sm" disabled onClick={onClick}>
        <CheckIcon />
      </IconButton>,
    )

    const button = screen.getByRole('button', { name: 'Ещё' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toBeEnabled()
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
    await expectNoA11yViolations(container)
  })

  it('раскрытая меню и включённый режим — состояния для чтеца', () => {
    render(
      <>
        <IconButton label="Добавить" primary aria-haspopup="menu" aria-expanded>
          <CheckIcon />
        </IconButton>
        <IconButton label="Подробности" aria-pressed>
          <CheckIcon />
        </IconButton>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Добавить' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Подробности', pressed: true })).toBeInTheDocument()
  })
})
