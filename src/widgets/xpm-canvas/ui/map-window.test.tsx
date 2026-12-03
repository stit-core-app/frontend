import { act, render, screen } from '@testing-library/react'
import { setOnlyMap, settleOnlyMap, subscribeOnlyMap } from '@/shared/lib'
import { SidePanelProvider } from '@/shared/ui/side-panel'
import { MapWindow } from './map-window'

const noop = () => undefined

afterEach(() =>
  act(() => {
    setOnlyMap(false)
    settleOnlyMap()
  }),
)

describe('окно карты', () => {
  it('«Только карта»: лист встал во всё окно и вернулся — прокрутка сдвинута на ту же величину, карта стоит', () => {
    render(
      <SidePanelProvider>
        <MapWindow name="Карта" width={800} height={600} onClear={noop} onLine={noop}>
          <div />
        </MapWindow>
      </SidePanelProvider>,
    )
    const frame = screen.getByRole('region', { name: 'Карта' })
    // Раскладку оболочки меняет отрисовка, которая идёт за сменой шага: подмена места — сразу за слушателем окна.
    let at = { x: 240, y: 56 }
    let next = { x: 0, y: 0 }
    frame.getBoundingClientRect = () => DOMRect.fromRect({ ...at, width: 800, height: 600 })
    const off = subscribeOnlyMap(() => {
      at = next
    })
    frame.scrollLeft = 2000
    frame.scrollTop = 1500

    act(() => setOnlyMap(true))
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([1760, 1444])
    act(() => settleOnlyMap())
    act(() => setOnlyMap(false))
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([1760, 1444])

    next = { x: 240, y: 56 }
    act(() => settleOnlyMap())
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([2000, 1500])
    off()
  })
})
