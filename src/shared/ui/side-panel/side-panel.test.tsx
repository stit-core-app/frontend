import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import {
  SidePanel,
  SidePanelProvider,
  SidePanelSlot,
  useSidePanelCover,
  useSidePanelEdge,
  useSidePanelShow,
} from './index'
import { useSidePanelCoverReport } from './slot'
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

function EdgeShown() {
  return <output aria-label="Край">{useSidePanelEdge()}</output>
}

function Edge({ panel = true }: { panel?: boolean }) {
  return (
    <SidePanelProvider>
      <main>
        {panel && <Screen />}
        <EdgeShown />
      </main>
      <SidePanelSlot />
    </SidePanelProvider>
  )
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

  it('язычок спрятанной панели показывает переданный знак, открытая — значок панели', async () => {
    const user = userEvent.setup()
    function WithSign() {
      const [open, setOpen] = useState(true)
      return (
        <SidePanelProvider>
          <main>
            <SidePanel
              label="Элемент карты"
              title="Пациент"
              tabIcon={<svg data-sign="person" aria-hidden="true" />}
              open={open}
              onOpenChange={setOpen}
            >
              <p>Содержимое</p>
            </SidePanel>
          </main>
          <SidePanelSlot />
        </SidePanelProvider>
      )
    }
    render(<WithSign />)

    const toggle = screen.getByRole('button', { name: 'Скрыть панель' })
    expect(toggle.innerHTML).not.toContain('data-sign="person"')

    await user.click(toggle)
    expect(toggle).toHaveAccessibleName('Показать панель: Пациент')
    expect(toggle.innerHTML).toContain('data-sign="person"')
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

  it('у правого края — открытая панель своей шириной, спрятанная — язычком, закрытая — ничем', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 360, 600),
    )
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(32)
    const user = userEvent.setup()
    const { rerender } = render(<Edge />)
    const edge = () => screen.getByRole('status', { name: 'Край' })
    expect(edge()).toHaveTextContent('360')

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    expect(edge()).toHaveTextContent('32')
    await user.click(screen.getByRole('button', { name: 'Показать панель: Точка 3' }))
    expect(edge()).toHaveTextContent('360')

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    rerender(<Edge panel={false} />)
    expect(edge()).toHaveTextContent(/^0$/)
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

// Справа: сколько закрывает панель и встала ли она без движения.
function Show() {
  const { cover, still } = useSidePanelShow()
  return <output aria-label="справа">{`${cover} ${still ? 'сразу' : 'с движением'}`}</output>
}

// Одна панель или другая на её месте: key — новая панель, как у панелей разных элементов.
function Panels({ shown }: { shown: 'нет' | 'Точка 3' | 'Точка 4' }) {
  const [open, setOpen] = useState(true)
  return (
    <SidePanelProvider>
      <main>
        {shown !== 'нет' && (
          <SidePanel
            key={shown}
            label="Элемент карты"
            title={shown}
            open={open}
            onOpenChange={setOpen}
          >
            <p id="opisanie">{shown}</p>
          </SidePanel>
        )}
        <Show />
      </main>
      <SidePanelSlot />
    </SidePanelProvider>
  )
}

// Выезд — классом @starting-style: он у тела, только когда панель выезжает.
const slides = (html: string) => html.includes('starting:translate-x-full')

interface Played {
  keyframes: PropertyIndexedKeyframes
  options: KeyframeAnimationOptions
  animation: { onfinish: (() => void) | null; oncancel: (() => void) | null }
}

let played: Played[] = []

// В happy-dom нет Web Animations: движение пишется в список, конец его тест зовёт сам.
function animate(keyframes: PropertyIndexedKeyframes, options: KeyframeAnimationOptions) {
  const animation = { onfinish: null, oncancel: null }
  played.push({ keyframes, options, animation })
  return animation
}

describe('движение панели', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 360, 600),
    )
    played = []
  })

  afterEach(() => {
    document.documentElement.style.removeProperty('--motion-transition-panelExit')
    Reflect.deleteProperty(Element.prototype, 'animate')
  })

  it('экран открылся сразу с панелью — она на месте без движения; спрятали и показали — выезжает', async () => {
    const user = userEvent.setup()
    const { container } = render(<Panels shown="Точка 3" />)
    expect(slides(container.innerHTML)).toBe(false)
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('360 сразу')

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('0')
    await user.click(screen.getByRole('button', { name: 'Показать панель: Точка 3' }))
    expect(slides(container.innerHTML)).toBe(true)
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('360 с движением')
  })

  it('открылась потом — выезжает; другая панель на её месте — без движения', () => {
    const { container, rerender } = render(<Panels shown="нет" />)
    rerender(<Panels shown="Точка 3" />)
    expect(slides(container.innerHTML)).toBe(true)
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('360 с движением')

    rerender(<Panels shown="Точка 4" />)
    expect(slides(container.innerHTML)).toBe(false)
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('360 сразу')
  })

  it('ушла или спрятана — копия доезжает до края, её не нажать и не прочесть; другая на её месте — копии нет', async () => {
    Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
    document.documentElement.style.setProperty('--motion-transition-panelExit', '200ms ease-out')
    const user = userEvent.setup()
    const { container, rerender } = render(<Panels shown="Точка 3" />)
    const copy = () => screen.getAllByText('Точка 3', { ignore: 'h2' }).map(({ id }) => id)

    await user.click(screen.getByRole('button', { name: 'Скрыть панель' }))
    const [gone] = played
    expect(gone?.keyframes).toEqual({ translate: ['0 0', '100% 0'] })
    expect(gone?.options).toEqual({ duration: 200, easing: 'ease-out' })
    // Спрятанное тело на месте, копия — без id, вне дерева чтеца и без нажатия.
    expect(copy()).toEqual(['opisanie', ''])
    expect(container.innerHTML).toMatch(
      /<div (?=[^>]*inert)(?=[^>]*aria-hidden="true")[^>]*class="@container/,
    )
    act(() => gone?.animation.onfinish?.())
    expect(copy()).toEqual(['opisanie'])

    await user.click(screen.getByRole('button', { name: 'Показать панель: Точка 3' }))
    rerender(<Panels shown="Точка 4" />)
    await act(() => Promise.resolve())
    expect(played).toHaveLength(1)

    rerender(<Panels shown="нет" />)
    await act(() => Promise.resolve())
    expect(played).toHaveLength(2)
    act(() => played[1]?.animation.oncancel?.())
    expect(screen.queryByText('Точка 4')).not.toBeInTheDocument()
  })
})

// Что сообщает панель: та же ширина — с движением или без.
function Reporter() {
  const report = useSidePanelCoverReport()
  return (
    <>
      <button type="button" onClick={() => report?.(320)}>
        едет
      </button>
      <button type="button" onClick={() => report?.(320, true)}>
        стоит
      </button>
      <Show />
    </>
  )
}

describe('слот панели', () => {
  it('та же ширина, а панель встала без движения или поехала — слот это замечает', async () => {
    const user = userEvent.setup()
    render(
      <SidePanelProvider>
        <Reporter />
      </SidePanelProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'едет' }))
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('320 с движением')
    await user.click(screen.getByRole('button', { name: 'стоит' }))
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('320 сразу')
    await user.click(screen.getByRole('button', { name: 'едет' }))
    expect(screen.getByRole('status', { name: 'справа' })).toHaveTextContent('320 с движением')
  })
})
