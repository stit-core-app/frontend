import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { addEscape, useOnlyMap } from '@/shared/lib'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { useToastFloor } from '@/shared/ui/toast'
import { type IslandMode, IslandToggle, type IslandTool, MapIsland } from './map-island'

const noop = () => undefined

interface Props {
  zoom?: number
  cover?: number
  edit?: ReactNode
  info?: IslandTool[]
  mode?: IslandMode | null
  onWhole?: () => void
}

function island({
  zoom = 0.75,
  cover = 0,
  edit,
  info = [],
  mode = null,
  onWhole = noop,
}: Props = {}) {
  return <MapIsland {...{ zoom, cover, edit, info, mode, onWhole }} />
}

const legend: IslandTool = {
  key: 'legend',
  label: 'Легенда',
  icon: <path d="M13 5h8" />,
  onClick: noop,
}

const tools = () => screen.getByRole('toolbar', { name: 'Инструменты карты' })

describe('островок', () => {
  it('«Подробности» — кнопка-признак в движении по карте, перед «Вся карта»: нажатость, подсказка и клавиши', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    const details = (
      <IslandToggle
        label="Подробности"
        hint="Описания под знаками"
        keys="Control+Q Alt+Q"
        icon={<path d="M4 15h16" />}
        pressed
        onToggle={onToggle}
      />
    )
    const { container } = render(
      <MapIsland zoom={0.75} cover={0} details={details} onWhole={noop} />,
    )
    const [toggle, whole, only, ...rest] = within(tools()).getAllByRole('button')

    expect(rest).toEqual([])
    expect(only).toHaveAccessibleName('Только карта')
    expect(toggle).toHaveAccessibleName('Подробности')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(toggle).toHaveAttribute('aria-description', 'Описания под знаками')
    expect(toggle).toHaveAttribute('aria-keyshortcuts', 'Control+Q Alt+Q')
    expect(toggle).toHaveAttribute('data-tip', 'Подробности. Описания под знаками')
    expect(whole).toHaveAccessibleName('Вся карта')
    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(whole).toHaveFocus()
    await user.click(toggle as HTMLElement)
    expect(onToggle).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('движение по карте — «Вся карта» и «Только карта»: масштаб колесом и клавишами, его число — для чтеца', async () => {
    const user = userEvent.setup()
    const onWhole = vi.fn()
    const { container } = render(island({ onWhole }))

    const [whole, only, ...rest] = within(tools()).getAllByRole('button')
    expect(rest).toEqual([])
    expect(only).toHaveAccessibleName('Только карта')
    expect(whole).toHaveAccessibleName('Вся карта')
    expect(whole).toHaveAttribute('data-tip', 'Вся карта')
    await user.click(whole as HTMLElement)
    expect(onWhole).toHaveBeenCalledOnce()
    expect(within(tools()).getByRole('status')).toHaveTextContent('75 %')
    await expectNoA11yViolations(container)
  })

  it('группа правки — первой, за ней сведения и движение; стрелки и Tab ведут и по её кнопкам', async () => {
    const user = userEvent.setup()
    const added = vi.fn()
    const edit = (
      <>
        <button type="button" data-tool="" tabIndex={-1} onClick={added}>
          Добавить
        </button>
        <button type="button" data-tool="" tabIndex={-1}>
          Соединить
        </button>
      </>
    )
    const { container } = render(
      <>
        <button type="button">До</button>
        {island({ edit, info: [legend] })}
        <button type="button">После</button>
      </>,
    )

    const names = (group: HTMLElement) =>
      within(group)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent)
    expect(within(tools()).getAllByRole('group').map(names)).toEqual([
      ['Добавить', 'Соединить'],
      ['Легенда'],
      ['Вся карта', 'Только карта'],
    ])

    await user.click(screen.getByRole('button', { name: 'До' }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Добавить' })).toHaveFocus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Легенда' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('button', { name: 'Соединить' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'После' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Соединить' })).toHaveFocus()
    await user.keyboard('{Home}{Enter}')
    expect(added).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('сведения карты — кнопки страницы: раскрытие, число в углу, своя группа', async () => {
    const user = userEvent.setup()
    const opened: string[] = []
    const info: IslandTool[] = [
      {
        key: 'summary',
        label: 'Описание карты',
        icon: <path d="M12 9h.01" />,
        expanded: true,
        controls: 'side',
        onClick: () => opened.push('описание'),
      },
      {
        key: 'comments',
        label: 'Открытые комментарии: 120',
        icon: <path d="M8 9h8" />,
        count: 120,
        onClick: () => opened.push('комментарии'),
      },
    ]
    const { container } = render(
      <>
        <div id="side" />
        {island({ info })}
      </>,
    )

    const [about, comments] = within(screen.getAllByRole('group')[0] as HTMLElement).getAllByRole(
      'button',
    )
    expect(about).toHaveAccessibleName('Описание карты')
    expect(about).toHaveAttribute('aria-expanded', 'true')
    expect(about).toHaveAttribute('aria-controls', 'side')
    expect(comments).toHaveAccessibleName('Открытые комментарии: 120')
    expect(comments).not.toHaveAttribute('aria-expanded')
    expect(within(comments as HTMLElement).getByText('99+')).toBeInTheDocument()

    await user.click(about as HTMLElement)
    await user.click(comments as HTMLElement)
    expect(opened).toEqual(['описание', 'комментарии'])
    await expectNoA11yViolations(container)
  })

  it('лупа — первой в движении по карте: имя для чтеца, своя подсказка и клавиша', async () => {
    const user = userEvent.setup()
    const opened: string[] = []
    const find: IslandTool = {
      key: 'search',
      label: 'Поиск по карте',
      tip: 'Поиск по карте (/)',
      keys: '/',
      group: 'move',
      icon: <path d="M21 21l-6 -6" />,
      onClick: () => opened.push('поиск'),
    }
    render(island({ info: [legend, find] }))

    const [facts, move] = screen.getAllByRole('group')
    expect(
      within(facts as HTMLElement)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Легенда'])
    const [lens, whole] = within(move as HTMLElement).getAllByRole('button')
    expect(lens).toHaveAccessibleName('Поиск по карте')
    expect(lens).toHaveAttribute('data-tip', 'Поиск по карте (/)')
    expect(lens).toHaveAttribute('aria-keyshortcuts', '/')
    expect(whole).toHaveAccessibleName('Вся карта')
    expect(within(facts as HTMLElement).getByRole('button')).toHaveAttribute('data-tip', 'Легенда')

    await user.click(lens as HTMLElement)
    expect(opened).toEqual(['поиск'])
  })

  it('одна остановка Tab, по кнопкам ведут стрелки, Home и End', async () => {
    const user = userEvent.setup()
    const page = (zoom: number) => (
      <>
        <button type="button">До</button>
        {island({ zoom, info: [legend] })}
        <button type="button">После</button>
      </>
    )
    const { rerender } = render(page(0.75))
    const focused = () => document.activeElement?.getAttribute('aria-label')

    await user.click(screen.getByRole('button', { name: 'До' }))
    await user.tab()
    expect(focused()).toBe('Легенда')
    await user.tab()
    expect(screen.getByRole('button', { name: 'После' })).toHaveFocus()

    await user.tab({ shift: true })
    expect(focused()).toBe('Легенда')
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('Вся карта')
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(focused()).toBe('Легенда')
    await user.keyboard('{ArrowLeft}')
    expect(focused()).toBe('Только карта')
    await user.keyboard('{Home}')
    expect(focused()).toBe('Легенда')
    await user.keyboard('{End}a')
    expect(focused()).toBe('Только карта')
    await user.keyboard('{ArrowLeft}')

    // Масштаб сменился, пока фокус вне островка: Tab вернёт туда, где фокус был.
    await user.tab()
    rerender(page(1))
    await user.tab({ shift: true })
    expect(focused()).toBe('Вся карта')
  })

  it('«Только карта» — признак общий с оболочкой: нажатость и подсказка по состоянию; Esc выключает последним, уход с карты — тоже', async () => {
    const user = userEvent.setup()
    const { unmount } = render(island())
    const only = within(tools()).getByRole('button', { name: 'Только карта' })
    const { result: shell } = renderHook(() => useOnlyMap())
    expect(only).toHaveAttribute('aria-pressed', 'false')
    expect(only).toHaveAttribute('data-tip', 'Только карта')
    expect(only).not.toHaveAttribute('aria-keyshortcuts')

    await user.click(only)
    expect(shell.current).toBe(true)
    expect(only).toHaveAttribute('aria-pressed', 'true')
    expect(only).toHaveAttribute('data-tip', 'Показать шапку и разделы (Esc)')
    expect(only).toHaveAttribute('aria-keyshortcuts', 'Escape')

    // Открытый шаг раньше — Esc закрывает сначала его.
    const panel = addEscape('panel', noop)
    await user.keyboard('{Escape}')
    expect(shell.current).toBe(true)
    panel()
    await user.keyboard('{Escape}')
    expect(shell.current).toBe(false)
    expect(only).toHaveAttribute('aria-pressed', 'false')

    await user.click(only)
    expect(shell.current).toBe(true)
    unmount()
    expect(shell.current).toBe(false)
  })

  it('строка режима над островком: что сделать дальше и «Отмена»', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const { rerender, container } = render(island())
    const [status] = screen.getAllByRole('status')
    expect(status).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: 'Отмена' })).not.toBeInTheDocument()

    rerender(island({ mode: { text: 'Выберите второй узел', onCancel } }))
    expect(status).toHaveTextContent('Выберите второй узел')
    await user.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(onCancel).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('Esc в режиме выходит из него, как «Отмена», — откуда бы ни нажали', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const { rerender } = render(island())
    await user.keyboard('{Escape}')
    expect(onCancel).not.toHaveBeenCalled()

    rerender(island({ mode: { text: 'Выберите второй узел', onCancel } }))
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('стоит посередине видимой части, под указателем — на месте, пока помещается левее панели', () => {
    // Окно — 1000 px, островок посередине — 400…600: панель до 400 px его не накрывает.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'toolbar'
        ? new DOMRect(400, 540, 200, 42)
        : new DOMRect(0, 0, 1000, 600)
    })
    const { rerender } = render(island())
    const shift = () => tools().style.translate

    expect(shift()).toBe('0px 0')
    rerender(island({ cover: 360 }))
    expect(shift()).toBe('-180px 0')
    rerender(island({ cover: 0 }))

    fireEvent.pointerEnter(tools())
    rerender(island({ cover: 360 }))
    expect(shift()).toBe('0px 0')
    rerender(island({ cover: 560 }))
    expect(shift()).toBe('-280px 0')
    rerender(island({ cover: 360 }))
    expect(shift()).toBe('0px 0')

    fireEvent.pointerLeave(tools())
    expect(shift()).toBe('-180px 0')
  })

  it('высота островка сменилась — уведомления встают по новой', () => {
    const observed = new Map<Element, () => void>()
    class Observer {
      readonly #update: () => void
      readonly unobserve = vi.fn()
      readonly disconnect = vi.fn()
      constructor(update: () => void) {
        this.#update = update
      }
      observe(element: Element) {
        observed.set(element, this.#update)
      }
    }
    vi.stubGlobal('ResizeObserver', Observer)
    onTestFinished(() => {
      vi.unstubAllGlobals()
    })
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(88)
    const { result } = renderHook(() => useToastFloor())
    render(island())
    expect(result.current).toBe(88)

    height.mockReturnValue(120)
    act(() => {
      for (const update of observed.values()) update()
    })
    expect(result.current).toBe(120)
    height.mockRestore()
  })

  it('кнопка с остановкой Tab ушла — остановка встаёт на первую', async () => {
    const user = userEvent.setup()
    const { rerender } = render(island({ info: [legend] }))
    await user.click(screen.getByRole('button', { name: 'Легенда' }))
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveAttribute('tabindex', '-1')

    rerender(island())
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveAttribute('tabindex', '0'),
    )
  })

  it('уведомления встают над ним и строкой режима, пока он на листе', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(88)
    const { result } = renderHook(() => useToastFloor())
    const view = render(island({ mode: { text: 'Выберите знак', onCancel: noop } }))
    expect(result.current).toBe(88)
    view.unmount()
    expect(result.current).toBe(0)
    height.mockRestore()
  })

  it('левее панели мало места — значки сведений уходят в «Ещё»: имя называет, что в меню; пункт открывает вид', async () => {
    // Лист под островком — 700 px, островок со всеми значками — 420.
    const space = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(700)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(420)
    const user = userEvent.setup()
    const onLegend = vi.fn()
    const summary: IslandTool = {
      key: 'summary',
      label: 'Описание карты',
      icon: <path d="M3 12h18" />,
      onClick: noop,
      expanded: true,
    }
    const info = [summary, { ...legend, onClick: onLegend }]
    const { container, rerender, unmount } = render(island({ info, cover: 360 }))

    // 700 − 360 − 2 × 16 = 308: значкам не хватает места.
    expect(within(tools()).queryByRole('button', { name: 'Легенда' })).not.toBeInTheDocument()
    const more = within(tools()).getByRole('button', {
      name: 'Ещё: что разобрать, описание, легенда',
    })
    expect(more).toHaveAttribute('aria-haspopup', 'menu')
    await user.click(more)
    const menu = screen.getByRole('menu', { name: 'Ещё: что разобрать, описание, легенда' })
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'Описание карты' })).toBeChecked()
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Легенда' }))
    expect(onLegend).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await expectNoA11yViolations(container)

    rerender(
      island({
        info: [...info, { ...legend, key: 'comments', label: 'Открытые комментарии: 2' }],
        cover: 360,
      }),
    )
    expect(
      within(tools()).getByRole('button', {
        name: 'Ещё: комментарии, что разобрать, описание, легенда',
      }),
    ).toBeInTheDocument()

    // Панель закрыли, указатель ушёл с островка: 700 − 32 = 668 — значки снова на островке.
    fireEvent.pointerLeave(tools())
    rerender(island({ info, cover: 0 }))
    expect(within(tools()).getByRole('button', { name: 'Легенда' })).toBeInTheDocument()
    unmount()

    // Поля у краёв в счёте: 450 − 2 × 16 = 418 — островку в 420 мало.
    space.mockReturnValue(450)
    const view = render(island({ info, cover: 0 }))
    expect(within(tools()).queryByRole('button', { name: 'Легенда' })).not.toBeInTheDocument()
    view.unmount()

    // Один значок «Ещё» не прячет: на его месте ничего не выгадать.
    space.mockReturnValue(300)
    render(island({ info: [legend], cover: 0 }))
    expect(within(tools()).getByRole('button', { name: 'Легенда' })).toBeInTheDocument()
  })
})
