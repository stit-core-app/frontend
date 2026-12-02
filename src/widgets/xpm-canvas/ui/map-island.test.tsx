import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { type IslandMode, type IslandTool, MapIsland } from './map-island'

const noop = () => undefined

interface Props {
  zoom?: number
  cover?: number
  info?: IslandTool[]
  mode?: IslandMode | null
  onStep?: (direction: 1 | -1) => void
  onWhole?: () => void
}

function island({
  zoom = 0.75,
  cover = 0,
  info = [],
  mode = null,
  onStep = noop,
  onWhole = noop,
}: Props = {}) {
  return <MapIsland {...{ zoom, cover, info, mode, onStep, onWhole }} />
}

const tools = () => screen.getByRole('toolbar', { name: 'Инструменты карты' })

describe('островок', () => {
  it('движение по карте: «Отдалить», «Приблизить», «Вся карта»; масштаб — для чтеца', async () => {
    const user = userEvent.setup()
    const steps: number[] = []
    const onWhole = vi.fn()
    const { container } = render(island({ onStep: (direction) => steps.push(direction), onWhole }))

    await user.click(screen.getByRole('button', { name: 'Приблизить' }))
    await user.click(screen.getByRole('button', { name: 'Отдалить' }))
    await user.click(screen.getByRole('button', { name: 'Вся карта' }))
    expect(steps).toEqual([1, -1])
    expect(onWhole).toHaveBeenCalledOnce()
    expect(within(tools()).getByRole('status')).toHaveTextContent('75 %')
    expect(screen.getByRole('button', { name: 'Отдалить' })).toHaveAttribute('title', 'Отдалить')
    await expectNoA11yViolations(container)
  })

  it('у предела кнопка остаётся в фокусе и говорит почему, но не срабатывает', async () => {
    const user = userEvent.setup()
    const onStep = vi.fn()
    const { rerender } = render(island({ zoom: 2, onStep }))
    const closer = screen.getByRole('button', { name: 'Приблизить' })

    await user.click(closer)
    expect(onStep).not.toHaveBeenCalled()
    expect(closer).toHaveAttribute('aria-disabled', 'true')
    expect(closer).toHaveAttribute('title', 'Это самый крупный масштаб — 200 %')

    rerender(island({ zoom: 0.1, onStep }))
    const further = screen.getByRole('button', { name: 'Отдалить' })
    expect(further).toHaveAttribute('aria-disabled', 'true')
    expect(further).toHaveAttribute('title', 'Это самый мелкий масштаб — 10 %')
    expect(closer).toHaveAttribute('aria-disabled', 'false')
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
    const info: IslandTool[] = [
      { key: 'legend', label: 'Легенда', icon: <path d="M13 5h8" />, onClick: noop },
    ]
    render(
      <>
        <button type="button">До</button>
        {island({ info })}
        <button type="button">После</button>
      </>,
    )

    await user.click(screen.getByRole('button', { name: 'До' }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Легенда' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'После' })).toHaveFocus()

    await user.tab({ shift: true })
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Отдалить' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Легенда' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('button', { name: 'Легенда' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    await user.keyboard('a')
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveFocus()

    await user.tab({ shift: true })
    await user.tab()
    expect(screen.getByRole('button', { name: 'Вся карта' })).toHaveFocus()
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
})
