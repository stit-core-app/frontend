import { fireEvent, render, screen } from '@testing-library/react'
import { nth } from '../lib/access'
import { buildModel } from '../lib/model'
import { lane, makeMap } from '../testing'
import { LaneTags } from './lane-tags'

const { lanes: LANES } = buildModel(
  makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Регистратура' })],
    nodes: [],
  }),
)
// Дорожки по 9 d: 288 px в масштабе 1.
const PLACES = [
  { id: 'a', top: 0, bottom: 9 },
  { id: 'b', top: 9, bottom: 18 },
]

// Окно 1000 × 600; карта в масштабе 1 начинается в x; имя — у левого верхнего угла ячейки; ярлычок 120 × 22.
// island — островок поверх карты; полоса этапов — 24 px.
function geometry(at: { x: number; island?: DOMRect }) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const { classList } = this
    if (classList.contains('xpm-window')) return new DOMRect(0, 0, 1000, 600)
    if (classList.contains('xpm-stage')) return new DOMRect(at.x, 0, 2000, 600)
    if (classList.contains('xpm-stage-band')) return new DOMRect(0, 0, 1000, 24)
    if (this.getAttribute('role') === 'toolbar') return at.island ?? new DOMRect(300, 540, 400, 48)
    return new DOMRect()
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains('xpm-lane-tag')) return 120
    return this.classList.contains('xpm-stage') ? 2000 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('xpm-lane-tag') ? 22 : 0
  })
  return at
}

// Окно карты в миниатюре: столбец имён на листе кеглем px, слой ярлычков рядом, островок под окном; полоса этапов —
// по band.
function Window({
  band = false,
  px = '14px',
  selected = null,
  onSelect = vi.fn(),
}: {
  band?: boolean
  px?: string
  selected?: string | null
  onSelect?: () => void
}) {
  return (
    <div>
      <section className="xpm-window" aria-label="Карта" tabIndex={-1}>
        <div className="xpm-stage">
          <ul aria-label="Дорожки">
            {LANES.map(({ id, name }) => (
              <li key={id} className="xpm-lane">
                <button type="button" className="xpm-role" style={{ fontSize: px }}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {band && (
          <div className="xpm-stages" data-on="">
            <div className="xpm-stage-band" />
          </div>
        )}
        <LaneTags
          lanes={LANES}
          places={PLACES}
          selected={selected === null ? null : { kind: 'lane', id: selected }}
          onSelect={onSelect}
        />
      </section>
      <div role="toolbar" aria-label="Инструменты карты" />
    </div>
  )
}

// Ярлычок — последняя кнопка с именем дорожки: первая — имя в столбце имён.
const tag = (name: string) => nth(screen.getAllByRole('button', { name, hidden: true }), -1)
const frame = () => screen.getByRole('region', { name: 'Карта' })

// Размер окна — у самого окна, как у браузера; прокрутка ставит ярлычки заново.
function sized() {
  for (const [key, value] of [
    ['clientWidth', 1000],
    ['clientHeight', 600],
  ] as const) {
    Object.defineProperty(frame(), key, { configurable: true, value })
  }
  fireEvent.scroll(frame())
}

afterEach(() => vi.restoreAllMocks())

describe('ярлычки дорожек', () => {
  it('начало карты ушло за левый край — ярлычки у края окна; вернулось — гаснут', () => {
    const at = geometry({ x: -500 })
    render(<Window />)
    sized()

    expect(tag('Пациент')).toHaveAttribute('data-on')
    expect(tag('Регистратура')).toHaveAttribute('data-on')
    expect(tag('Пациент')).not.toHaveAttribute('data-side')
    expect(tag('Пациент')).toHaveAttribute('tabindex', '-1')

    at.x = 0
    fireEvent.scroll(frame())
    expect(tag('Пациент')).not.toHaveAttribute('data-on')
    expect(tag('Регистратура')).not.toHaveAttribute('data-on')
  })

  it('коробка дорожки — от ширины ярлычка левее начала до правого края карты, в координатах содержимого окна', () => {
    geometry({ x: -500 })
    const { container } = render(<Window />)
    sized()

    expect(container.innerHTML).toContain('left: -620px; top: 0px; width: 2120px; height: 288px;')
    expect(container.innerHTML).toContain('left: -620px; top: 288px; width: 2120px; height: 288px;')
    expect(container.innerHTML).toContain('--tag-top: 6px')
  })

  it('видна полоса этапов — ярлычки ниже неё; островок над местом ярлычка — ярлычка нет', () => {
    geometry({ x: -500, island: new DOMRect(0, 20, 400, 48) })
    const { container } = render(<Window band />)
    sized()

    expect(container.innerHTML).toContain('--tag-top: 30px')
    expect(tag('Пациент')).not.toHaveAttribute('data-on')
    expect(tag('Регистратура')).toHaveAttribute('data-on')
  })

  it('мельче 10 px имени не прочитать — ярлычок снаружи у начала дорожки', () => {
    geometry({ x: 300 })
    render(<Window px="9px" />)
    sized()

    expect(tag('Пациент')).toHaveAttribute('data-on')
    expect(tag('Пациент')).toHaveAttribute('data-side', 'out')
  })

  it('нажатие на ярлычок выбирает дорожку, как имя; выбранная — нажата', () => {
    geometry({ x: -500 })
    const onSelect = vi.fn()
    render(<Window selected="b" onSelect={onSelect} />)
    sized()

    fireEvent.click(tag('Пациент'))
    expect(onSelect).toHaveBeenCalledWith({ kind: 'lane', id: 'a' })
    expect(tag('Регистратура')).toHaveAttribute('aria-pressed', 'true')
    expect(tag('Пациент')).toHaveAttribute('aria-pressed', 'false')
    // подсказка — что такое дорожка; у выбранной её нет: о ней говорит панель
    expect(tag('Пациент')).toHaveAttribute(
      'data-tip',
      'Дорожка участника. Каждая следующая обслуживает ту, что выше',
    )
    expect(tag('Регистратура')).not.toHaveAttribute('data-tip')
  })

  it('гаснет ярлычок в фокусе — фокус на карте', () => {
    const at = geometry({ x: -500 })
    render(<Window />)
    sized()
    tag('Пациент').focus()

    at.x = 0
    fireEvent.scroll(frame())
    expect(frame()).toHaveFocus()
  })
})
