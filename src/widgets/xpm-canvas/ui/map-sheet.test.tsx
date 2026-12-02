import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapSelection } from '../model/selection'
import { event, flow, lane, makeMap, point, stubTextSizes, touch } from '../testing'
import { MapCanvas } from './map-canvas'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Клиника' })],
  nodes: [
    point('1', 'a', { name: 'Запись', channels: ['mail', 'site'] }),
    point('2', 'a', { name: 'Приём' }),
    point('3', 'b', { name: 'Анализы', channels: ['нет'] }),
  ],
  links: [flow('1', '2'), flow('2', '3')],
  channels: [
    { id: 'mail', name: 'Почта', note: 'письмо' },
    { id: 'site', name: 'Сайт' },
  ],
})

// Страница вокруг холста: держит выбор и показывает его текстом.
function Harness({ map }: { map: XpmMap }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <>
      <MapCanvas name="Карта" map={map} selected={selected} onSelect={setSelected} />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

function setup(map = MAP) {
  const { container } = render(<Harness map={map} />)
  return {
    container,
    user: userEvent.setup(),
    selection: () => screen.getByRole('status', { name: 'выбор' }),
  }
}

const sheet = () => within(screen.getByRole('region', { name: 'Карта' }))
const sign = (name: RegExp) => sheet().getByRole('button', { name })

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('каналы под именем точки', () => {
  it('чтецу каналы называет описание знака, имя знака прежнее', async () => {
    const { container } = setup()

    expect(sign(/, 1$/)).toHaveAccessibleName('Запись, 1')
    expect(sign(/, 1$/)).toHaveAttribute('aria-description', 'Каналы: Почта, Сайт')
    expect(sign(/, 3$/)).toHaveAttribute('aria-description', 'Каналы: нет')
    expect(sign(/, 2$/)).not.toHaveAttribute('aria-description')
    await expectNoA11yViolations(container)
  })

  it('плашки — на листе и в замере: раскладка знает их место', () => {
    setup()

    expect(sheet().getAllByText('Почта', { selector: '.xpm-chip' })).toHaveLength(1)
    expect(screen.getAllByText('Почта', { selector: '.xpm-chip' })).toHaveLength(2)
  })
})

describe('выбор знака и клавиши', () => {
  // Две дорожки: 1 → 2 по первой, 3 — на второй под 2, веха С1 над точкой 1.
  const KEYS = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Клиника' })],
    nodes: [
      point('1', 'a'),
      point('2', 'a'),
      point('3', 'b'),
      event('С1', 'a', { role: 'веха', attach: '1' }),
    ],
    links: [flow('1', '2'), flow('2', '3')],
  })
  const stops = () =>
    sheet()
      .getAllByRole('button', { name: /^Точка/ })
      .filter((button) => button.tabIndex === 0)
      .map((button) => button.getAttribute('aria-label'))

  it('повторное нажатие на выбранный знак снимает выбор', async () => {
    const { user, selection } = setup(KEYS)

    await user.click(sign(/, 2$/))
    expect(selection()).toHaveTextContent('node 2')
    await user.click(sign(/, 2$/))
    expect(selection()).toHaveTextContent('нет')
  })

  it('у знаков одна остановка Tab: первый знак первой дорожки, потом выбранный', async () => {
    const { user } = setup(KEYS)

    expect(stops()).toEqual(['Точка 1, 1'])
    await user.click(sign(/, 3$/))
    expect(stops()).toEqual(['Точка 3, 3'])
  })

  it('стрелки ведут фокус по знакам, Home и End — к краям дорожки; Enter выбирает и снимает выбор', async () => {
    const { user, selection } = setup(KEYS)
    sign(/, 1$/).focus()

    await user.keyboard('{ArrowRight}')
    expect(sign(/, 2$/)).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(sign(/, 3$/)).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(sign(/, 3$/)).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(sign(/, 2$/)).toHaveFocus()
    await user.keyboard('{Home}')
    expect(sign(/, 1$/)).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(sign(/, 1$/)).toHaveFocus()
    await user.keyboard('{End}')
    expect(sign(/, 2$/)).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(sign(/, С1$/)).toHaveFocus()
    expect(stops()).toEqual(['Точка С1, С1'])

    await user.keyboard('{Enter}')
    expect(selection()).toHaveTextContent('node С1')
    await user.keyboard('{Enter}')
    expect(selection()).toHaveTextContent('нет')
  })

  it('Shift со стрелкой фокус не трогает: им двигается карта', async () => {
    const { user } = setup(KEYS)
    sign(/, 1$/).focus()

    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(sign(/, 1$/)).toHaveFocus()
  })
})

describe('выбор линии', () => {
  // 1 → 2 — короткая, 1 → 3 идёт дальше, на другую дорожку; у линии 2 → 3 подпись.
  const LINES = makeMap({
    lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Клиника' })],
    nodes: [point('1', 'a'), point('2', 'a'), point('3', 'b')],
    links: [
      flow('1', '2'),
      flow('1', '3'),
      touch('2', '3', { label: 'звонок', delay: { time: 'сутки' } }),
    ],
  })

  it('подпись линии выбирает линию, и окно карты этот выбор не снимает; задержка не нажимается', async () => {
    const { user, selection } = setup(LINES)

    await user.click(sheet().getByText('звонок'))
    expect(selection()).toHaveTextContent('link 2>3')
    await user.click(sheet().getByText('сутки'))
    expect(selection()).toHaveTextContent('нет')
  })

  it('полосы нажатия — у каждой линии, длинная лежит под короткой', () => {
    const { container } = setup(LINES)
    const { innerHTML: html } = container
    const at = (id: string) => html.search(new RegExp(`data-line="${id.replace('>', '(>|&gt;)')}"`))

    expect(at('1>3')).toBeGreaterThan(-1)
    expect(at('1>3')).toBeLessThan(at('1>2'))
  })
})
