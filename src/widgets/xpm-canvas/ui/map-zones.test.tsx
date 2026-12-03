import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapSelection } from '../model/selection'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Врач' })],
  nodes: [point('1', 'a'), point('2', 'b'), point('3', 'a')],
  links: [flow('1', '2'), flow('2', '3')],
  zones: [
    { id: 'z1', kind: 'серая зона', from: '2', to: '2', lanes: ['b'], note: 'Кто звонит' },
    { id: 'z2', kind: 'белое пятно', from: '3', to: '3', lanes: ['a'] },
  ],
})

function Harness({ start = null }: { start?: MapSelection | null }) {
  const [selected, setSelected] = useState<MapSelection | null>(start)
  return (
    <>
      <MapCanvas name="Карта" slug="zapis" map={MAP} selected={selected} onSelect={setSelected} />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

const selection = () => screen.getByRole('status', { name: 'выбор' })
const label = (name: RegExp) => screen.getByRole('button', { name })
// Область зоны и знак «?» — для мыши: чтецу зону называет подпись.
const hidden = (id: string, text: string) => {
  const found = screen
    .getAllByRole('button', { hidden: true })
    .find(
      (button) =>
        button.getAttribute('data-zone') === id &&
        button.getAttribute('aria-hidden') === 'true' &&
        button.textContent === text,
    )
  if (!found) throw new Error(`нет кнопки зоны ${id} «${text}»`)
  return found
}

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

describe('серые зоны и белые пятна нажимаются', () => {
  it('подпись — кнопка с видом зоны и подсказкой, что он значит', async () => {
    const { container } = render(<Harness />)

    expect(label(/^Серая зона/)).toHaveAttribute('aria-pressed', 'false')
    expect(label(/^Серая зона/)).toHaveAttribute(
      'data-tip',
      'Серая зона — понимание мутное. Пока она есть, карта не закончена',
    )
    expect(label(/^Белое пятно/)).toHaveAttribute(
      'data-tip',
      'Белое пятно — понимания нет. Пока оно есть, карта не закончена',
    )
    await expectNoA11yViolations(container)
  })

  it('нажатие подписи выбирает зону, повторное — снимает выбор', async () => {
    render(<Harness />)
    const user = userEvent.setup()

    await user.click(label(/^Серая зона/))
    expect(selection()).toHaveTextContent('zone z1')
    expect(label(/^Серая зона/)).toHaveAttribute('aria-pressed', 'true')
    // Справа уже разбор зоны: подсказка о виде молчит.
    expect(label(/^Серая зона/)).not.toHaveAttribute('data-tip')

    await user.click(label(/^Серая зона/))
    expect(selection()).toHaveTextContent('нет')
  })

  it('нажатие на область зоны выбирает её, и окно карты выбор не снимает', async () => {
    render(<Harness />)
    const user = userEvent.setup()

    await user.click(hidden('z1', ''))
    expect(selection()).toHaveTextContent('zone z1')
    expect(hidden('z1', '')).toHaveAttribute('data-on', 'true')
    expect(hidden('z2', '')).not.toHaveAttribute('data-on')

    await user.click(hidden('z1', ''))
    expect(selection()).toHaveTextContent('нет')
  })

  it('знак «?» белого пятна выбирает его', () => {
    render(<Harness />)

    fireEvent.click(hidden('z2', '?'))

    expect(selection()).toHaveTextContent('zone z2')
  })

  it('карта — одна остановка Tab: Tab с окна карты ведёт на знак, мимо подписей зон', async () => {
    render(<Harness />)
    const user = userEvent.setup()
    screen.getByRole('region', { name: 'Карта' }).focus()

    await user.tab()

    expect(screen.getByRole('button', { name: /Точка 1/ })).toHaveFocus()
  })

  it('чтец: Enter на подписи выбирает зону, Esc снимает выбор', async () => {
    render(<Harness />)
    const user = userEvent.setup()
    label(/^Белое пятно/).focus()

    await user.keyboard('{Enter}')
    expect(selection()).toHaveTextContent('zone z2')

    await user.keyboard('{Escape}')
    expect(selection()).toHaveTextContent('нет')
  })

  it('выбор знака снимает выбор зоны: зона снова без отметки', async () => {
    render(<Harness start={{ kind: 'zone', id: 'z1' }} />)
    const user = userEvent.setup()
    expect(label(/^Серая зона/)).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: /Точка 1/ }))

    expect(selection()).toHaveTextContent('node 1')
    expect(label(/^Серая зона/)).toHaveAttribute('aria-pressed', 'false')
  })
})
