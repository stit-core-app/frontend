import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { XpmMap } from '@/entities/xpm-map'
import { lightLine } from '../model/lit-line'
import { flow, lane, makeMap, point, stubTextSizes } from '../testing'
import { MapCanvas } from './map-canvas'

// Знак рисуется, когда перерисовывается его узел: по нарисованным знакам видно, какие узлы перерисовал лист.
const drawn = vi.hoisted(() => new Set<string>())
vi.mock('./sign', async (importOriginal) => {
  const real: typeof import('./sign') = await importOriginal()
  return {
    Sign: (props: Parameters<typeof real.Sign>[0]) => {
      drawn.add(props.node.id)
      return <real.Sign {...props} />
    },
  }
})

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' })],
  nodes: [point('1', 'a'), point('2', 'a'), point('3', 'a'), point('4', 'a')],
  links: [flow('1', '2'), flow('2', '3', { label: 'потом' }), flow('3', '4')],
})

const canvas = (map: XpmMap) => (
  <MapCanvas name="Карта" slug="zapis" map={map} selected={null} onSelect={vi.fn()} />
)
const sheet = () => within(screen.getByRole('region', { name: 'Карта' }))
const sign = (id: string) => sheet().getByRole('button', { name: new RegExp(`, ${id}$`) })
// Рамки наведения у знаков — разметка без ролей: смотрим её.
const ends = (container: HTMLElement) =>
  [...container.innerHTML.matchAll(/data-node="([^"]+)"[^>]*data-put=""/g)].map(([, id]) => id)

beforeEach(() => stubTextSizes())

afterEach(() => vi.restoreAllMocks())

it('наведение перерисовывает только свои знаки: под указателем, концы линии и линии из панели', () => {
  render(canvas(MAP))
  const after = (move: () => void) => {
    drawn.clear()
    move()
    return [...drawn].sort()
  }

  expect(after(() => fireEvent.pointerEnter(sign('2')))).toEqual(['2'])
  expect(after(() => fireEvent.pointerLeave(sign('2')))).toEqual(['2'])
  expect(after(() => fireEvent.pointerEnter(sheet().getByText('потом')))).toEqual(['2', '3'])
  expect(after(() => fireEvent.pointerLeave(sheet().getByText('потом')))).toEqual(['2', '3'])
  expect(after(() => act(() => lightLine('3>4')))).toEqual(['3', '4'])
  expect(after(() => act(() => lightLine(null)))).toEqual(['3', '4'])
})

it('указатель сильнее фокуса с клавиатуры; ушёл — рамка у знака в фокусе; фокус ушёл — рамок нет', async () => {
  const user = userEvent.setup()
  const { container } = render(canvas(MAP))

  await user.tab()
  expect(ends(container)).toEqual(['1'])
  await user.hover(sign('3'))
  expect(ends(container)).toEqual(['3'])
  await user.unhover(sign('3'))
  expect(ends(container)).toEqual(['1'])
  act(() => sign('1').blur())
  expect(ends(container)).toEqual([])
})

it('карта сменилась — у её новой линии под указателем рамки концов', () => {
  const short = makeMap({
    lanes: [lane('a', { name: 'Пациент' })],
    nodes: [point('1', 'a'), point('2', 'a'), point('3', 'a')],
    links: [flow('1', '2')],
  })
  const { container, rerender } = render(canvas(short))
  rerender(canvas(MAP))

  fireEvent.pointerEnter(sheet().getByText('потом'))
  expect(ends(container)).toEqual(['2', '3'])
})
