import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { AddMenu } from './add-menu'

function setup(reasons?: ComponentProps<typeof AddMenu>['reasons']) {
  const onPick = vi.fn()
  const { container } = render(<AddMenu buttonId="add" onPick={onPick} reasons={reasons} />)
  return { onPick, container, user: userEvent.setup() }
}

const button = () => screen.getByRole('button', { name: 'Добавить' })
const items = () => screen.getAllByRole('menuitem').map(({ textContent }) => textContent)

describe('меню «Добавить»', () => {
  it('кнопка островка раскрывает меню видов; фокус — на первом пункте', async () => {
    const { user, container } = setup()
    expect(button()).toHaveAttribute('id', 'add')
    expect(button()).toHaveAttribute('data-tool')
    expect(button()).toHaveAttribute('aria-haspopup', 'menu')
    expect(button()).toHaveAttribute('aria-expanded', 'false')

    await user.click(button())

    expect(screen.getByRole('menu', { name: 'Добавить' })).toBeInTheDocument()
    expect(button()).toHaveAttribute('aria-expanded', 'true')
    expect(items()).toEqual([
      'Точка',
      'Триггер',
      'Событие',
      'Барьер',
      'Этап',
      'Серая зона',
      'Коридор',
    ])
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

  it('недоступный пункт остаётся в меню: причина — в подсказке и у чтеца, нажатие ничего не делает', async () => {
    const { user, onPick, container } = setup({
      barrier: 'karta.pravka-karty.need-point.tooltip',
      stage: 'karta.pravka-karty.stage-exists.tooltip',
    })

    await user.click(button())
    const barrier = screen.getByRole('menuitem', { name: 'Барьер' })
    expect(barrier).toHaveAttribute('aria-disabled', 'true')
    expect(barrier).toHaveAttribute('data-tip', 'Сначала выберите точку')
    expect(barrier).toHaveAttribute('data-tip-place', 'right')
    expect(barrier).toHaveAccessibleDescription('Сначала выберите точку')
    expect(screen.getByRole('menuitem', { name: 'Этап' })).toHaveAccessibleDescription(
      'С этого столбца уже начинается этап',
    )
    expect(screen.getByRole('menuitem', { name: 'Коридор' })).not.toHaveAttribute('aria-disabled')
    expect(screen.getByRole('menuitem', { name: 'Коридор' })).not.toHaveAttribute('data-tip')
    await expectNoA11yViolations(container)

    await user.click(barrier)
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: 'Серая зона' }))
    expect(onPick).toHaveBeenLastCalledWith('zone', false)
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
