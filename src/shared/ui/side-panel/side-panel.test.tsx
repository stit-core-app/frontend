import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanel, SidePanelProvider, SidePanelSlot } from './index'

function Screen() {
  const [open, setOpen] = useState(true)
  return (
    <SidePanel label="Элемент карты" title="Точка 3" open={open} onOpenChange={setOpen}>
      <label>
        Имя
        <input />
      </label>
    </SidePanel>
  )
}

function Layout({ slot = true }: { slot?: boolean }) {
  return (
    <SidePanelProvider>
      <main>
        <h1>Карта</h1>
        <Screen />
      </main>
      {slot && <SidePanelSlot />}
    </SidePanelProvider>
  )
}

describe('SidePanel', () => {
  it('стоит в слоте рядом с main, а не внутри него', async () => {
    const { container } = render(<Layout />)

    const panel = screen.getByRole('complementary', { name: 'Элемент карты' })
    expect(within(panel).getByRole('heading', { name: 'Точка 3' })).toBeVisible()
    expect(screen.getByRole('main')).not.toContainElement(panel)
    await expectNoA11yViolations(container)
  })

  it('«Скрыть» прячет содержимое, та же кнопка возвращает его с набранным', async () => {
    const user = userEvent.setup()
    const { container } = render(<Layout />)
    await user.type(screen.getByLabelText('Имя'), 'Запись')

    const hide = screen.getByRole('button', { name: 'Скрыть панель', expanded: true })
    await user.click(hide)
    expect(screen.queryByRole('heading', { name: 'Точка 3' })).not.toBeInTheDocument()
    expect(hide).toHaveAccessibleName('Показать панель: Точка 3')
    expect(hide).toHaveAttribute('aria-expanded', 'false')
    expect(hide).toHaveFocus()
    await expectNoA11yViolations(container)

    await user.click(hide)
    expect(screen.getByRole('heading', { name: 'Точка 3' })).toBeVisible()
    expect(screen.getByLabelText('Имя')).toHaveValue('Запись')
  })

  it('без слота или провайдера панели нет', () => {
    render(<Layout slot={false} />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()

    render(
      <>
        <Screen />
        <SidePanelSlot />
      </>,
    )
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })
})
