import { act, render, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { need } from '../lib/access'
import { Layout, layoutMap } from '../lib/layout'
import type { LayoutRequest } from '../lib/layout-job'
import { layOutJob } from '../lib/layout-job'
import { layoutKey, pack, remember } from '../lib/layout-memory'
import { measureTexts } from '../lib/measure'
import { buildModel } from '../lib/model'
import { flow, lane, makeMap, point, stubTextSizes, trigger } from '../testing'
import { MapPreview } from './map-preview'
import { MeasureLayer } from './measure-layer'

// Своя карта на тест: раскладки одного теста память вкладки другому не отдаёт. Знаков — точка, триггер и ещё
// 1 + more точек.
const own = (tag: string, more = 0) => {
  const ends = Array.from({ length: 1 + more }, (_, index) => `${tag}${index + 2}`)
  return makeMap({
    lanes: [lane('a'), lane('b')],
    nodes: [point(`${tag}1`, 'a'), trigger(`${tag}Т`, 'a'), ...ends.map((id) => point(id, 'b'))],
    links: [flow(`${tag}1`, `${tag}Т`), ...ends.map((id) => flow(`${tag}Т`, id))],
  })
}

// «Вся карта», которую окно карты уже разложило и держит в памяти вкладки: тексты — тем же слоем замера.
function laidByWindow(map: XpmMap) {
  const layer = createRef<HTMLDivElement>()
  const { unmount } = render(<MeasureLayer ref={layer} model={buildModel(map)} />)
  const sizes = measureTexts(need(layer.current))
  unmount()
  const layout = layoutMap(map, (key) => sizes.get(key) ?? [0, 0], 'overview')
  remember(layoutKey(map, sizes, 'overview'), pack(layout))
}

// Холст рисует в журнал знаки: круг ключевой точки — arc, ромб — closePath.
function drawing() {
  const signs: string[] = []
  const context = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'arc' || name === 'closePath') return () => signs.push(name)
        // ширина подписи — для переноса имён точек
        if (name === 'measureText') return () => ({ width: 0 })
        return () => undefined
      },
      set: () => true,
    },
  )
  const paint = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(context as unknown as CanvasRenderingContext2D)
  return { signs, paint }
}

const html = (container: HTMLElement) => container.innerHTML

// Воркер раскладки без потока: запросы копит, отвечает по команде теста.
function workers() {
  const made: { posted: LayoutRequest[]; answer: () => void }[] = []
  class FakeWorker extends EventTarget {
    readonly posted: LayoutRequest[] = []
    readonly terminate = vi.fn()
    constructor() {
      super()
      made.push(this)
    }
    postMessage(asked: LayoutRequest) {
      this.posted.push(asked)
    }
    answer() {
      const asked = this.posted.at(-1)
      if (asked) this.dispatchEvent(new MessageEvent('message', { data: layOutJob(asked) }))
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  return made
}

beforeEach(() => {
  stubTextSizes()
  for (const [key, value] of [
    ['clientWidth', 400],
    ['clientHeight', 300],
  ] as const) {
    Object.defineProperty(HTMLCanvasElement.prototype, key, { configurable: true, value })
  }
})

afterEach(() => {
  Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientWidth')
  Reflect.deleteProperty(HTMLCanvasElement.prototype, 'clientHeight')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('миниатюра карты', () => {
  it('«Вся карта» уже разложена окном карты — миниатюра берёт её из памяти вкладки, не считая', () => {
    const map = own('а')
    laidByWindow(map)
    const laid = vi.spyOn(Layout.prototype, 'result')
    const { signs } = drawing()
    const { container } = render(<MapPreview map={map} />)

    expect(signs.toSorted()).toEqual(['arc', 'arc', 'closePath'])
    expect(laid).not.toHaveBeenCalled()
    expect(html(container)).not.toContain('xpm-measure')
  })

  it('в памяти раскладки нет — она считается и рисуется, слой замера уходит', async () => {
    const laid = vi.spyOn(Layout.prototype, 'result')
    const { signs } = drawing()
    const { container } = render(<MapPreview map={own('б')} />)

    expect(html(container)).toContain('xpm-measure')
    await waitFor(() => expect(signs).toHaveLength(3))
    expect(laid).toHaveBeenCalledOnce()
    expect(html(container)).not.toContain('xpm-measure')
    await expectNoA11yViolations(container)
  })

  it('начертания карты грузятся до замера; замер начал загрузку — карта меряется снова, когда она кончится', async () => {
    let fetched: () => void = () => undefined
    const fetching = new Promise<FontFace[]>((resolve) => {
      fetched = () => resolve([])
    })
    let loaded: () => void = () => undefined
    const ready = new Promise<void>((resolve) => {
      loaded = resolve
    })
    const fonts = { status: 'loaded', ready, load: vi.fn(() => fetching) }
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts })
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'fonts')
    })
    const laid = vi.spyOn(Layout.prototype, 'result')
    const { signs } = drawing()
    render(<MapPreview map={own('в')} />)
    expect(fonts.load).toHaveBeenCalledWith(
      expect.stringMatching(/^italic 16px/),
      expect.stringContaining('Точка в1'),
    )

    stubTextSizes({}, () => {
      fonts.status = 'loading'
    })
    await act(async () => {
      fetched()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(laid).not.toHaveBeenCalled()

    stubTextSizes()
    await act(async () => {
      fonts.status = 'loaded'
      loaded()
      await ready
    })
    await waitFor(() => expect(signs).toHaveLength(3))
    expect(laid).toHaveBeenCalledOnce()
  })

  it('та же карта снова в карточке — без замера и расчёта', async () => {
    const map = own('л')
    const { signs } = drawing()
    const { unmount } = render(<MapPreview map={map} />)
    await waitFor(() => expect(signs).toHaveLength(3))
    unmount()

    const laid = vi.spyOn(Layout.prototype, 'result')
    let measured = 0
    stubTextSizes({}, () => {
      measured += 1
    })
    const { container } = render(<MapPreview map={map} />)

    expect(signs).toHaveLength(6)
    expect(html(container)).not.toContain('xpm-measure')
    expect(measured).toBe(0)
    expect(laid).not.toHaveBeenCalled()
  })

  it('холст сменил размер — рисунок заново; карточки нет — наблюдение снято', () => {
    const map = own('г')
    laidByWindow(map)
    const fired: (() => void)[] = []
    const observed: Element[] = []
    const closed = vi.fn()
    class Observer {
      readonly unobserve = vi.fn()
      readonly disconnect = closed
      constructor(update: () => void) {
        fired.push(update)
      }
      observe(element: Element) {
        observed.push(element)
      }
    }
    vi.stubGlobal('ResizeObserver', Observer)
    const { signs, paint } = drawing()
    const { unmount } = render(<MapPreview map={map} />)

    expect(observed).toEqual(paint.mock.contexts.slice(0, 1))
    act(() => fired.at(-1)?.())
    expect(signs).toHaveLength(6)
    unmount()
    expect(closed).toHaveBeenCalledOnce()
  })

  it('другая карта — новая раскладка; карточки уже нет — ответ не рисуется', async () => {
    const { signs } = drawing()
    const { rerender, unmount } = render(<MapPreview map={own('д')} />)
    await waitFor(() => expect(signs).toHaveLength(3))

    rerender(<MapPreview map={own('е', 1)} />)
    await waitFor(() => expect(signs).toHaveLength(3 + 4))

    const laid = vi.spyOn(Layout.prototype, 'result')
    rerender(<MapPreview map={own('ж')} />)
    unmount()
    await act(async () => {
      await Promise.resolve()
    })
    expect(laid).not.toHaveBeenCalled()
    expect(signs).toHaveLength(7)
  })

  it('ответ воркера для прежней карты пришёл позже новой — на холсте остаётся новая', async () => {
    const made = workers()
    const { signs } = drawing()
    const next = own('и', 1)
    laidByWindow(next)
    const { container, rerender } = render(<MapPreview map={own('к')} />)
    await vi.waitFor(() => expect(made[0]?.posted).toHaveLength(1))

    rerender(<MapPreview map={next} />)
    expect(signs).toHaveLength(4)
    made[0]?.answer()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(html(container)).not.toContain('xpm-measure')
    expect(signs).toHaveLength(4)
  })

  it('раскладка не удалась — на холсте ничего: бумага карты', async () => {
    const laid = vi.spyOn(Layout.prototype, 'result').mockImplementation(() => {
      throw new Error('сбой')
    })
    const { signs } = drawing()
    const { container } = render(<MapPreview map={own('з')} />)

    await waitFor(() => expect(laid).toHaveBeenCalledOnce())
    await act(async () => {
      await Promise.resolve()
    })
    expect(signs).toEqual([])
    expect(html(container)).toContain('xpm-measure')
  })
})
