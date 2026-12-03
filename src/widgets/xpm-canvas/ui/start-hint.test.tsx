import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { useStartHint } from '../model/start-hint'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' })],
  nodes: [point('1', 'a'), point('2', 'a')],
  links: [flow('1', '2')],
})

const canvas = (map: XpmMap) => (
  <MapCanvas name="Карта" slug="zapis" map={map} selected={null} onSelect={vi.fn()} />
)
const sheet = () => within(screen.getByRole('region', { name: 'Карта' }))

beforeEach(() => {
  stubTextSizes()
  localStorage.clear()
  useStartHint.setState({ closed: false })
})

afterEach(() => vi.restoreAllMocks())

describe('подсказка у начала карты', () => {
  it('на карте со знаками — заметка в три строки на листе карты; клавиша — ярче остального', async () => {
    const { container } = render(canvas(MAP))

    const note = within(sheet().getByRole('note'))
    expect(note.getByText('Наведите на точку — появится карточка с тем, что под ней')).toBeVisible()
    expect(note.getByText('Наведите на линию — подсветятся знаки на её концах')).toBeVisible()
    expect(note.getByText('— подробности под всеми точками', { exact: false })).toHaveTextContent(
      'Ctrl+Q — подробности под всеми точками',
    )
    expect(note.getByText('Ctrl+Q').tagName).toBe('KBD')
    await expectNoA11yViolations(container)
  })

  it('крестик прячет её и запоминает; карта не двигается, выбор не снимается', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<MapCanvas name="Карта" slug="zapis" map={MAP} selected={null} onSelect={onSelect} />)
    const frame = screen.getByRole('region', { name: 'Карта' })
    const place = [frame.scrollLeft, frame.scrollTop]

    await user.click(sheet().getByRole('button', { name: 'Закрыть подсказку' }))

    expect(sheet().queryByRole('note')).toBeNull()
    expect(useStartHint.getState().closed).toBe(true)
    expect([frame.scrollLeft, frame.scrollTop]).toEqual(place)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('первый вид оставляет над картой место под неё — высоту плашки и 12; закрытая места не берёт', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(72)
    const { unmount } = render(canvas(MAP))
    expect(screen.getByRole('region', { name: 'Карта' }).scrollTop).toBe(1000 - 24 - 72 - 12)
    unmount()

    useStartHint.setState({ closed: true })
    render(canvas(MAP))
    expect(screen.getByRole('region', { name: 'Карта' }).scrollTop).toBe(1000 - 24)
  })

  it('закрытую не рисует ни одна карта', () => {
    useStartHint.setState({ closed: true })
    render(canvas(MAP))

    expect(sheet().queryByRole('note')).toBeNull()
  })

  it('на карте без знаков её нет', () => {
    render(canvas(makeMap({ lanes: [lane('a', { name: 'Пациент' })], nodes: [] })))

    expect(sheet().queryByRole('note')).toBeNull()
  })

  it('картинка карты в «Файлах» — с подробностями и без подсказки; масштаб 75 % и в невысоком окне', () => {
    // в окне 800 × 300 правило первого вида взяло бы масштаб мельче
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
    render(
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={MAP}
        selected={null}
        onSelect={vi.fn()}
        withDetails
      />,
    )

    expect(sheet().queryByRole('note')).toBeNull()
    expect(screen.getByRole('button', { name: 'Подробности' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      within(screen.getByRole('toolbar', { name: 'Инструменты карты' })).getByRole('status'),
    ).toHaveTextContent('75 %')
  })

  it('вход на карту — общий вид: «Подробности» отжаты', () => {
    render(canvas(MAP))

    expect(screen.getByRole('button', { name: 'Подробности' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('Esc её не закрывает: фокус и Esc остаются карте', async () => {
    const user = userEvent.setup()
    render(canvas(MAP))

    await user.click(sheet().getByRole('button', { name: 'Точка «Точка 1»' }))
    await user.keyboard('{Escape}')

    expect(sheet().getByRole('note')).toBeVisible()
    expect(useStartHint.getState().closed).toBe(false)
  })
})
