import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { MapView } from '../lib/view'
import type { MapSelection } from '../model/selection'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'
import type { IslandMode } from './map-island'

// Две дорожки, серая зона у точки 2 и белое пятно у точки 3.
const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' }), lane('b', { name: 'Регистратура' })],
  nodes: [point('1', 'a'), point('2', 'a'), point('3', 'b')],
  links: [flow('1', '2'), flow('2', '3')],
  zones: [
    { id: 'z1', kind: 'серая зона', from: '2', to: '2', lanes: ['a'] },
    { id: 'z2', kind: 'белое пятно', from: '3', to: '3', lanes: ['b'] },
  ],
})

function Harness({
  start,
  map = MAP,
  mode,
}: {
  start: MapSelection | null
  map?: XpmMap
  mode?: IslandMode
}) {
  const [selected, setSelected] = useState<MapSelection | null>(start)
  return (
    <>
      <MapCanvas
        name="Карта"
        slug="zapis"
        map={map}
        selected={selected}
        onSelect={setSelected}
        mode={mode}
      />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

const spotted = (html: string) => html.includes('class="xpm-spot"')

beforeEach(() => stubTextSizes())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('место выбранной зоны', () => {
  it('рамка у зоны и ярлык «вид · место из всех»; «×» снимает выбор и прячет рамку', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness start={{ kind: 'zone', id: 'z2' }} />)

    expect(spotted(container.innerHTML)).toBe(true)
    expect(screen.getByText('Белое пятно · 2 из 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Снять подсветку' }))
    expect(screen.getByRole('status', { name: 'выбор' })).toHaveTextContent('нет')
    expect(spotted(container.innerHTML)).toBe(false)
  })

  it('выбран знак, зоны нет на карте или идёт режим — рамки нет', () => {
    const { container, rerender } = render(<Harness start={{ kind: 'node', id: '2' }} />)
    expect(spotted(container.innerHTML)).toBe(false)

    rerender(<Harness key="нет" start={{ kind: 'zone', id: 'z9' }} />)
    expect(spotted(container.innerHTML)).toBe(false)

    rerender(
      <Harness
        key="режим"
        start={{ kind: 'zone', id: 'z1' }}
        mode={{ text: 'Выберите второй узел', onCancel: vi.fn() }}
      />,
    )
    expect(spotted(container.innerHTML)).toBe(false)
    expect(screen.queryByText('Серая зона · 1 из 2')).not.toBeInTheDocument()
  })

  it('зону не видно целиком — карта едет к ней тем же переходом, что и масштаб, и на первом показе', () => {
    const bring = vi.spyOn(MapView.prototype, 'bring').mockImplementation(() => undefined)
    render(<Harness start={{ kind: 'zone', id: 'z1' }} />)

    expect(bring).toHaveBeenCalledOnce()
    expect(bring.mock.calls[0]?.some((shift) => shift !== 0)).toBe(true)
  })
})
