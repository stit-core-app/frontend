import { act, render, renderHook, screen } from '@testing-library/react'
import { createRef, type RefObject } from 'react'
import { layoutMap, type MapLayout } from '../lib/layout'
import { flow, makeMap, point, sizeOf } from '../testing'
import { useMapPicking } from './map-picking'

// Точки 1, 2 и 3 в дорожке a, ток из 1 в 2.
const MAP = makeMap({
  nodes: [point('1'), point('2'), point('3')],
  links: [flow('1', '2')],
})
// Один и тот же выбор на все отрисовки: новый объект — новый режим.
const PICK = { kind: 'connect', node: '1' } as const
const SHEET = { current: null }

function connecting(onConnect: (from: string, to: string) => void) {
  const onCancel = vi.fn()
  return renderHook(() =>
    useMapPicking({
      map: MAP,
      model: null,
      layout: null,
      pick: PICK,
      onConnect,
      onMove: undefined,
      onCancel,
      sheet: SHEET,
    }),
  )
}

describe('«Соединить»: второй узел линии', () => {
  it('узел, от которого ведут линию, с собой не соединяется; дорожка — не узел', () => {
    const onConnect = vi.fn()
    const { result } = connecting(onConnect)

    act(() => result.current.select?.({ kind: 'node', id: '1' }))
    act(() => result.current.select?.({ kind: 'lane', id: 'a' }))
    act(() => result.current.select?.(null))

    expect(onConnect).not.toHaveBeenCalled()
    expect(result.current.mode?.text).toBe('Выберите второй узел: нажатием или стрелками и Enter')
  })

  it('с узлом, куда линия уже идёт, — просьба выбрать другой; с новым — линия', () => {
    const onConnect = vi.fn()
    const { result } = connecting(onConnect)

    act(() => result.current.select?.({ kind: 'node', id: '2' }))
    expect(onConnect).not.toHaveBeenCalled()
    expect(result.current.mode?.text).toBe('Выберите другой узел: такая линия уже есть')

    act(() => result.current.select?.({ kind: 'node', id: '3' }))
    expect(onConnect).toHaveBeenCalledExactlyOnceWith('1', '3')
  })
})

describe('«Соединить»: фокус на знаке, от которого ведут линию', () => {
  // Знаки, как на карте: обёртка узла с data-node и кнопка знака.
  function Signs({
    ids,
    sheet,
  }: {
    ids: readonly string[]
    sheet: RefObject<HTMLDivElement | null>
  }) {
    return (
      <div ref={sheet}>
        {ids.map((id) => (
          <div key={id} data-node={id}>
            <button type="button" className="xpm-sign">
              {id}
            </button>
          </div>
        ))}
      </div>
    )
  }
  const laid = () => layoutMap(MAP, (key) => sizeOf(key))
  function picking(sheet: RefObject<HTMLDivElement | null>, layout: MapLayout | null) {
    return renderHook(
      ({ next }) =>
        useMapPicking({
          map: MAP,
          model: null,
          layout: next,
          pick: PICK,
          onConnect: vi.fn(),
          onMove: undefined,
          onCancel: vi.fn(),
          sheet,
        }),
      { initialProps: { next: layout } },
    )
  }
  const sign = (name: string) => screen.getByRole('button', { name })

  it('раскладка пришла позже режима — фокус встаёт на знак, когда он появился', () => {
    const sheet = createRef<HTMLDivElement>()
    const view = render(<Signs ids={[]} sheet={sheet} />)
    const { rerender } = picking(sheet, null)
    expect(screen.queryByRole('button', { name: '1' })).not.toBeInTheDocument()

    view.rerender(<Signs ids={['1', '2']} sheet={sheet} />)
    rerender({ next: laid() })
    expect(sign('1')).toHaveFocus()
  })

  it('знак, на который фокус увели стрелками, новая раскладка не сбивает', () => {
    const sheet = createRef<HTMLDivElement>()
    render(<Signs ids={['1', '2']} sheet={sheet} />)
    const { rerender } = picking(sheet, laid())
    expect(sign('1')).toHaveFocus()

    act(() => sign('2').focus())
    rerender({ next: laid() })
    expect(sign('2')).toHaveFocus()
  })
})
