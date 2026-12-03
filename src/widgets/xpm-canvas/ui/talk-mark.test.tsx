import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { lane, makeMap, point, stubTextSizes, trigger } from '../testing'
import { MapCanvas } from './map-canvas'

const MAP = makeMap({
  lanes: [lane('a', { name: 'Пациент' })],
  nodes: [point('1', 'a'), trigger('Т1'), point('2', 'a')],
})

beforeEach(() => stubTextSizes())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup(talks?: ReadonlyMap<string, number>) {
  const onTalk = vi.fn()
  const onSelect = vi.fn()
  const view = render(
    <MapCanvas
      name="Карта"
      slug="zapis"
      map={MAP}
      selected={null}
      onSelect={onSelect}
      talks={talks}
      onTalk={onTalk}
    />,
  )
  return { onTalk, onSelect, user: userEvent.setup(), ...view }
}

describe('отметка открытых комментариев у знака', () => {
  it('число над знаком; нажатие ведёт к веткам знака и выбора не трогает', async () => {
    const { onTalk, onSelect, user, container } = setup(
      new Map([
        ['2', 3],
        ['Т1', 1],
      ]),
    )

    const mark = screen.getByRole('button', { name: 'Комментарии, 3: Точка 2' })
    expect(mark).toHaveTextContent('3')
    expect(mark).not.toHaveAttribute('data-tip')
    expect(mark).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('button', { name: 'Комментарии, 1: Точка Т1' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Комментарии, .*Точка 1$/ })).toBeNull()
    await expectNoA11yViolations(container)

    await user.click(mark)

    expect(onTalk).toHaveBeenCalledWith('2')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('без веток — отметок нет', () => {
    setup()
    expect(screen.queryByRole('button', { name: /^Комментарии, / })).toBeNull()
  })
})
