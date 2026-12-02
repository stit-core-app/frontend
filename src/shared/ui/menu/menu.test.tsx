import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMenu } from '@/shared/lib'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { Menu, MenuGroupLabel, MenuSeparator, menuRow } from './menu'

// Меню у своей кнопки — как в оболочке: строки с data-row, раскрытие и фокус — у useMenu.
function ProfileMenu({ role }: { role?: 'menu' | 'navigation' }) {
  const { open, boxRef, buttonRef, toggle, close, openOnArrow } = useMenu()
  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={openOnArrow}
      >
        Профиль
      </button>
      <Menu open={open} placement="right-end" aria-label="Меню кабинета" role={role}>
        <MenuGroupLabel>Кабинет</MenuGroupLabel>
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-row=""
          onClick={close}
          className={menuRow}
        >
          Подпись
        </button>
        <MenuSeparator />
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-row=""
          onClick={close}
          className={menuRow}
        >
          Выйти
        </button>
      </Menu>
    </div>
  )
}

describe('Menu', () => {
  it('закрытое меню скрыто от чтеца; открытое — с именем и фокусом на первом пункте', async () => {
    const user = userEvent.setup()
    const { container } = render(<ProfileMenu />)

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Профиль' }))

    expect(screen.getByRole('menu', { name: 'Меню кабинета' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Подпись' })).toHaveFocus()
    expect(screen.getByText('Кабинет')).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('Esc закрывает и возвращает фокус кнопке; пункт закрывает меню', async () => {
    const user = userEvent.setup()
    render(<ProfileMenu />)
    const trigger = screen.getByRole('button', { name: 'Профиль' })

    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    await user.click(trigger)
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Выйти' })).toHaveFocus()
    await user.click(screen.getByRole('menuitem', { name: 'Выйти' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('переходы ссылками — навигация с тем же листом', async () => {
    const user = userEvent.setup()
    render(<ProfileMenu role="navigation" />)

    await user.click(screen.getByRole('button', { name: 'Профиль' }))
    expect(screen.getByRole('navigation', { name: 'Меню кабинета' })).toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
