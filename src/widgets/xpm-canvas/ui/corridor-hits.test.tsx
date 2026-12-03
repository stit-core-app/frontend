import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { UNIT } from '../lib/geometry'
import { layoutMap, type MapLayout } from '../lib/layout'
import type { MapSelection } from '../model/selection'
import { event, flow, makeMap, point, sizeOf } from '../testing'
import { CorridorHits, corridorParts, corridorWords } from './corridor-hits'

// Вехи над первой и третьей точками дорожки и событие во второй: коридор от вехи С1 до вехи С2, внутри — С3.
const MILESTONES = {
  nodes: [
    point('1'),
    point('2'),
    point('3'),
    point('4', 'b'),
    event('С1', 'a', { role: 'веха', attach: '1' }),
    event('С2', 'a', { role: 'веха', attach: '3' }),
    event('С3', 'b', { role: 'управляющее' }),
  ],
  links: [flow('1', '2'), flow('2', '3'), flow('С3', '4')],
}
const CLOSED = makeMap({
  ...MILESTONES,
  corridors: [{ id: 'k1', from: 'С1', to: 'С2', event: 'С3' }],
})
const OPEN = makeMap({ ...MILESTONES, corridors: [{ id: 'k1', from: 'С1', event: 'С3' }] })

const layOut = (map: XpmMap) => layoutMap(map, (key) => sizeOf(key))

function bandOf(layout: MapLayout) {
  const [band] = layout.corridors
  if (!band) throw new Error('коридора нет в раскладке')
  return band
}

const xOf = (layout: MapLayout, id: string) =>
  layout.nodes.find(({ node }) => node.id === id)?.x ?? Number.NaN

function Harness({ map }: { map: XpmMap }) {
  const [selected, setSelected] = useState<MapSelection | null>(null)
  return (
    <>
      <CorridorHits map={map} layout={layOut(map)} selected={selected} onSelect={setSelected} />
      <output aria-label="выбор">{selected ? `${selected.kind} ${selected.id}` : 'нет'}</output>
    </>
  )
}

describe('куски полосы коридора', () => {
  it('у закрытого коридора — от знака начала до знака события внутри и от него до знака конца', () => {
    const layout = layOut(CLOSED)
    const band = bandOf(layout)
    const inside = xOf(layout, 'С3')

    expect(band.open).toBe(false)
    expect(corridorParts(layout, band, 'С3')).toEqual([
      [band.x0 + 0.6, inside - 0.6],
      [inside + 0.6, band.x1 - 0.6],
    ])
  })

  it('открытый коридор нажимается до конца полосы и на полклетки дальше', () => {
    const layout = layOut(OPEN)
    const band = bandOf(layout)

    expect(band.open).toBe(true)
    expect(corridorParts(layout, band, 'С3').at(-1)?.[1]).toBe(band.x1 + 0.5)
  })

  it('события внутри нет или его знак не на полосе — кусок один, во всю полосу', () => {
    const layout = layOut(CLOSED)
    const band = bandOf(layout)
    const whole = [[band.x0 + 0.6, band.x1 - 0.6]]

    expect(corridorParts(layout, band, undefined)).toEqual(whole)
    expect(corridorParts(layout, band, 'С9')).toEqual(whole)
    // Точка 1 — под вехой начала: её знак у края полосы, полосу он не режет.
    expect(xOf(layout, '1')).toBe(band.x0)
    expect(corridorParts(layout, band, '1')).toEqual(whole)
  })
})

describe('слова о коридоре', () => {
  it('имена событий начала и конца; без конца коридор открыт; события нет на карте — его id', () => {
    expect(corridorWords(CLOSED, 'k1')).toEqual({
      open: 'false',
      from: 'Точка С1',
      to: 'Точка С2',
    })
    expect(corridorWords(OPEN, 'k1')).toEqual({ open: 'true', from: 'Точка С1', to: '' })
    expect(
      corridorWords(
        makeMap({ ...MILESTONES, corridors: [{ id: 'k2', from: 'С8', to: 'С9', event: 'С3' }] }),
        'k2',
      ),
    ).toEqual({ open: 'false', from: 'С8', to: 'С9' })
  })
})

describe('полоса коридора на холсте', () => {
  it('кнопка с именем коридора поверх полосы, без остановки Tab; нажатие выбирает коридор, второе снимает', async () => {
    const user = userEvent.setup()
    const {
      container: { innerHTML },
    } = render(<Harness map={CLOSED} />)
    const band = screen.getByRole('button', { name: 'Коридор от «Точка С1» до «Точка С2»' })
    const laid = bandOf(layOut(CLOSED))

    expect(band).toHaveAttribute('tabindex', '-1')
    expect(band).toHaveAttribute(
      'data-tip',
      'Коридор — между двумя событиями в любой момент возможны отмена, отказ или возврат',
    )
    expect(band).toHaveStyle({
      left: `${laid.x0 * UNIT}px`,
      width: `${(laid.x1 - laid.x0) * UNIT}px`,
      height: `${0.5 * UNIT}px`,
    })
    expect(innerHTML.split('class="xpm-corridor-part"')).toHaveLength(3)

    await user.click(band)
    expect(screen.getByRole('status', { name: 'выбор' })).toHaveTextContent('corridor k1')
    expect(band).toHaveAttribute('aria-pressed', 'true')

    await user.click(band)
    expect(screen.getByRole('status', { name: 'выбор' })).toHaveTextContent('нет')
    expect(band).toHaveAttribute('aria-pressed', 'false')
  })

  it('открытый коридор — «после «…»», полоса на полклетки длиннее', () => {
    render(<Harness map={OPEN} />)
    const laid = bandOf(layOut(OPEN))

    expect(screen.getByRole('button', { name: 'Коридор после «Точка С1»' })).toHaveStyle({
      width: `${(laid.x1 - laid.x0 + 0.5) * UNIT}px`,
    })
  })
})
