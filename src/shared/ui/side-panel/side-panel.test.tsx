import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanel, SidePanelProvider, SidePanelSlot, useSidePanelCover } from './index'
import { usePanelWidth } from './width'

beforeEach(() => {
  usePanelWidth.setState({ width: 360 })
})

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

function Cover() {
  return <output>{useSidePanelCover()}</output>
}

function Layout({ slot = true, panel = true }: { slot?: boolean; panel?: boolean }) {
  return (
    <SidePanelProvider>
      <main>
        <h1>Карта</h1>
        {panel && <Screen />}
        <Cover />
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

  it('открытая панель говорит, сколько закрывает справа; скрытая и закрытая — ничего', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 360, 600),
    )
    const user = userEvent.setup()
    const { rerender } = render(<Layout />)
    expect(screen.getByRole('status')).toHaveTextContent('360')

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    expect(screen.getByRole('status')).toHaveTextContent('0')
    await user.click(screen.getByRole('button', { name: 'Показать панель: Точка 3' }))
    expect(screen.getByRole('status')).toHaveTextContent('360')

    rerender(<Layout panel={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('0')
  })

  it('ширину тянут за левый край и клавишами: 320–560, двойное нажатие и Enter — обычная', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <SidePanelProvider>
        <SidePanel
          label="Элемент карты"
          title="Точка 3"
          head={<h2>Ключевая точка</h2>}
          bodyLabel="Подробности элемента"
          resize={{ label: 'Ширина панели', tip: 'Потяните, чтобы изменить ширину' }}
          open
          onOpenChange={() => undefined}
        >
          <p>Блок</p>
        </SidePanel>
        <SidePanelSlot />
      </SidePanelProvider>,
    )
    const grip = screen.getByRole('separator', { name: 'Ширина панели' })
    const width = () => grip.getAttribute('aria-valuenow')
    expect(screen.getByRole('heading', { name: 'Ключевая точка' })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Подробности элемента' })).toHaveTextContent('Блок')
    expect(width()).toBe('360')

    grip.focus()
    await user.keyboard('{ArrowLeft}')
    expect(width()).toBe('380')
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(width()).toBe('340')
    await user.keyboard('{End}')
    expect(width()).toBe('560')
    await user.keyboard('{ArrowLeft}')
    expect(width()).toBe('560')
    await user.keyboard('{Home}')
    expect(width()).toBe('320')
    await user.keyboard('{Enter}')
    expect(width()).toBe('360')
    await user.keyboard('a')
    expect(width()).toBe('360')

    grip.setPointerCapture = () => undefined
    fireEvent.pointerDown(grip, { button: 0, pointerId: 1, clientX: 1000 })
    fireEvent.pointerMove(grip, { pointerId: 1, clientX: 900 })
    expect(width()).toBe('460')
    fireEvent.pointerUp(grip, { pointerId: 1, clientX: 900 })
    fireEvent.pointerMove(grip, { pointerId: 1, clientX: 600 })
    expect(width()).toBe('460')
    fireEvent.pointerDown(grip, { button: 2, pointerId: 2, clientX: 900 })
    fireEvent.pointerMove(grip, { pointerId: 2, clientX: 600 })
    expect(width()).toBe('460')
    expect(JSON.parse(localStorage.getItem('app.side-width.v1') ?? '{}')).toMatchObject({
      state: { width: 460 },
    })

    await user.dblClick(grip)
    expect(width()).toBe('360')
    await expectNoA11yViolations(container)
  })

  it('Esc на шаге «панель» отдаёт тому, кто её открыл, скрытая Esc не берёт; на тело указывает «Скрыть панель»', async () => {
    const user = userEvent.setup()
    const escaped = vi.fn()
    const panel = (open: boolean) => (
      <SidePanelProvider>
        <SidePanel
          id="vid-sprava"
          label="Легенда"
          title="Легенда"
          open={open}
          onOpenChange={() => undefined}
          onEscape={escaped}
        >
          <button type="button">Строка</button>
        </SidePanel>
        <SidePanelSlot />
      </SidePanelProvider>
    )
    const { rerender } = render(panel(true))
    expect(screen.getByRole('button', { name: 'Скрыть панель' })).toHaveAttribute(
      'aria-controls',
      'vid-sprava',
    )

    await user.click(screen.getByRole('button', { name: 'Строка' }))
    await user.keyboard('{Enter}')
    expect(escaped).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(escaped).toHaveBeenCalledOnce()

    rerender(panel(false))
    await user.keyboard('{Escape}')
    expect(escaped).toHaveBeenCalledOnce()
  })

  it('тело берёт фокус, когда внутри нечему его взять: прокрутка с клавиатуры', async () => {
    const user = userEvent.setup()
    render(
      <SidePanelProvider>
        <SidePanel
          label="Легенда"
          title="Легенда"
          bodyLabel="Знаки"
          bodyFocus
          open
          onOpenChange={() => undefined}
        >
          <p>Знаки карты</p>
        </SidePanel>
        <SidePanelSlot />
      </SidePanelProvider>,
    )
    await user.tab()
    expect(screen.getByRole('region', { name: 'Знаки' })).toHaveFocus()
  })

  it('без ручки ширины ширина обычная, даже если её меняли', () => {
    usePanelWidth.setState({ width: 500 })
    render(<Layout />)
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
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
