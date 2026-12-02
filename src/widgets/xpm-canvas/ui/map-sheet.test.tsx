import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapSelection } from '../model/selection'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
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
