import { fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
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
    const [toggle, whole, ...rest] = within(tools()).getAllByRole('button')

    expect(rest).toEqual([])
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

  it('движение по карте — одна «Вся карта»: масштаб колесом и клавишами, его число — для чтеца', async () => {
    const user = userEvent.setup()
    const onWhole = vi.fn()
    const { container } = render(island({ onWhole }))

    const [whole, ...rest] = within(tools()).getAllByRole('button')
    expect(rest).toEqual([])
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
      ['Вся карта'],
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
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('Легенда')
    await user.keyboard('{ArrowLeft}')
    expect(focused()).toBe('Вся карта')
    await user.keyboard('{Home}')
    expect(focused()).toBe('Легенда')
    await user.keyboard('{End}a')
    expect(focused()).toBe('Вся карта')

    // Масштаб сменился, пока фокус вне островка: Tab вернёт туда, где фокус был.
    await user.tab()
    rerender(page(1))
    await user.tab({ shift: true })
    expect(focused()).toBe('Вся карта')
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

  it('уведомления встают над ним и строкой режима, пока он на листе', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(88)
    const { result } = renderHook(() => useToastFloor())
    const view = render(island({ mode: { text: 'Выберите знак', onCancel: noop } }))
    expect(result.current).toBe(88)
    view.unmount()
    expect(result.current).toBe(0)
    height.mockRestore()
  })
})
