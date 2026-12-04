import { act, render, screen } from '@testing-library/react'
import { setOnlyMap, settleOnlyMap, subscribeOnlyMap } from '@/shared/lib'
import { SidePanel, SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import { MapView } from '../lib/view'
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

// Окно карты и панель справа шириной 360: открыта или спрятана, aim — выбранный знак.
function Sheet({ open, aim = null }: { open: boolean | null; aim?: string | null }) {
  return (
    <SidePanelProvider>
      <MapWindow name="Карта" width={800} height={600} aim={aim} onClear={noop} onLine={noop}>
        <div data-node="7">Знак</div>
      </MapWindow>
      {open !== null && (
        <SidePanel label="Элемент карты" title="Точка 7" open={open} onOpenChange={noop}>
          <p>Точка 7</p>
        </SidePanel>
      )}
      <SidePanelSlot />
    </SidePanelProvider>
  )
}

describe('окно и панель справа', () => {
  // Отступ окна справа и запас листа справа — переменные у корня окна.
  const side = (html: string) =>
    /--side: (\d+)px; --side-room: (\d+)px/.exec(html)?.slice(1).map(Number)

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.matches('.xpm-window')) return new DOMRect(0, 0, 1000, 600)
      if (this.matches('[data-node]')) return new DOMRect(900, 200, 60, 40)
      return new DOMRect(0, 0, 360, 600)
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    document.documentElement.style.setProperty('--motion-transition-panelEnter', '200ms ease-out')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.documentElement.style.removeProperty('--motion-transition-panelEnter')
  })

  it('экран открылся с панелью — окно сразу левее неё; спрятали — сразу во всю ширину, у листа запас справа', () => {
    const { container, rerender } = render(<Sheet open />)
    expect(side(container.innerHTML)).toEqual([360, 0])

    rerender(<Sheet open={false} />)
    expect(side(container.innerHTML)).toEqual([0, 360])

    // Показали снова — панель выезжает, окно ужимается, когда она доехала.
    rerender(<Sheet open />)
    expect(side(container.innerHTML)).toEqual([0, 360])
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(side(container.innerHTML)).toEqual([360, 0])
  })

  it('панель выезжает — окно ужимается, когда она доехала; запас листа справа держит прокрутку', () => {
    const { container, rerender } = render(<Sheet open={null} />)
    expect(side(container.innerHTML)).toEqual([0, 0])

    rerender(<Sheet open />)
    expect(side(container.innerHTML)).toEqual([0, 360])
    act(() => {
      vi.advanceTimersByTime(199)
    })
    expect(side(container.innerHTML)).toEqual([0, 360])
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(side(container.innerHTML)).toEqual([360, 0])

    // Спрятали и показали снова — панель снова выезжает: окно ужимается, когда она доехала, а не сразу.
    rerender(<Sheet open={false} />)
    expect(side(container.innerHTML)).toEqual([0, 360])
    rerender(<Sheet open />)
    expect(side(container.innerHTML)).toEqual([0, 360])
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(side(container.innerHTML)).toEqual([360, 0])
  })

  it('выбранный знак под выезжающей панелью — карта отъезжает ровно на недостающее, с полем 24', () => {
    const bring = vi.spyOn(MapView.prototype, 'bring').mockImplementation(noop)
    const { rerender } = render(<Sheet open={null} aim="7" />)
    expect(bring).not.toHaveBeenCalled()

    rerender(<Sheet open aim="7" />)
    // Видно 1000 − 360 = 640: правый край знака 960 и поле 24 — сдвиг на 344.
    expect(bring).toHaveBeenCalledExactlyOnceWith(344, 0)

    act(() => {
      vi.advanceTimersByTime(200)
    })
    rerender(<Sheet open aim={null} />)
    rerender(<Sheet open aim="7" />)
    // Окно уже левее панели: знак виден целиком — 1000 из 1000.
    expect(bring).toHaveBeenCalledOnce()
  })
})

describe('табличка с легендой на листе', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('стоит под последней дорожкой через 0,9 d; лист растёт на её высоту — прокрутка и «Вся карта» берут её', () => {
    let measured: () => void = noop
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(update: () => void) {
          measured = update
        }
        observe = noop
        disconnect = noop
      },
    )
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('xpm-foot') ? 200 : 0
    })
    const resize = vi.spyOn(MapView.prototype, 'resize')
    const { container } = render(
      <SidePanelProvider>
        <MapWindow
          name="Карта"
          width={800}
          height={600}
          foot={<p>Табличка</p>}
          onClear={noop}
          onLine={noop}
        >
          <div />
        </MapWindow>
      </SidePanelProvider>,
    )

    // 600 + 0,9 × 32: отступ от низа последней дорожки — кегль её имени.
    expect(container.innerHTML).toContain(
      '<div class="xpm-foot" style="top: 628.8px;"><p>Табличка</p>',
    )
    act(() => measured())
    expect(resize).toHaveBeenLastCalledWith(800, 828.8, [])
  })

  it('без таблички лист — только дорожки', () => {
    const resize = vi.spyOn(MapView.prototype, 'resize')
    render(
      <SidePanelProvider>
        <MapWindow name="Карта" width={800} height={600} onClear={noop} onLine={noop}>
          <div />
        </MapWindow>
      </SidePanelProvider>,
    )

    expect(resize).toHaveBeenLastCalledWith(800, 600, [])
  })
})
