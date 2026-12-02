import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { AddMenu } from './add-menu'

function setup() {
  const onPick = vi.fn()
  const { container } = render(<AddMenu buttonId="add" onPick={onPick} />)
  return { onPick, container, user: userEvent.setup() }
}

const button = () => screen.getByRole('button', { name: 'Добавить' })
const items = () => screen.getAllByRole('menuitem').map(({ textContent }) => textContent)

describe('меню «Добавить»', () => {
  it('кнопка островка раскрывает меню видов: точка, триггер, событие; фокус — на первом пункте', async () => {
    const { user, container } = setup()
    expect(button()).toHaveAttribute('id', 'add')
    expect(button()).toHaveAttribute('data-tool')
    expect(button()).toHaveAttribute('aria-haspopup', 'menu')
    expect(button()).toHaveAttribute('aria-expanded', 'false')

    await user.click(button())

    expect(screen.getByRole('menu', { name: 'Добавить' })).toBeInTheDocument()
    expect(button()).toHaveAttribute('aria-expanded', 'true')
    expect(items()).toEqual(['Точка', 'Триггер', 'Событие'])
    expect(screen.getByRole('menuitem', { name: 'Точка' })).toHaveFocus()
    await expectNoA11yViolations(container)
  })

  it('нажатие на пункт закрывает меню и называет вид; с клавиатуры — с пометкой «клавишами»', async () => {
    const { user, onPick } = setup()

    await user.click(button())
    await user.click(screen.getByRole('menuitem', { name: 'Триггер' }))
    expect(onPick).toHaveBeenLastCalledWith('trigger', false)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    button().focus()
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenLastCalledWith('event', true)
    expect(onPick).toHaveBeenCalledTimes(2)
  })

  it('Esc закрывает меню и возвращает фокус на кнопку', async () => {
    const { user, onPick } = setup()

    await user.click(button())
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button()).toHaveFocus()
    expect(onPick).not.toHaveBeenCalled()
  })
})
