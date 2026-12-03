import { whenIdle } from './idle'

describe('whenIdle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('в простое браузера — через requestIdleCallback; отмена снимает работу', () => {
    const callbacks: Array<() => void> = []
    const cancel = vi.fn()
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => callbacks.push(callback))
    vi.stubGlobal('cancelIdleCallback', cancel)
    const work = vi.fn()

    const stop = whenIdle(work)
    expect(work).not.toHaveBeenCalled()
    callbacks[0]?.()
    expect(work).toHaveBeenCalledOnce()
    stop()
    expect(cancel).toHaveBeenCalledWith(1)
  })

  it('без requestIdleCallback — после текущей задачи; отменённая до неё работа не идёт', () => {
    vi.stubGlobal('requestIdleCallback', undefined)
    vi.useFakeTimers()
    const work = vi.fn()
    const cancelled = vi.fn()

    whenIdle(work)
    whenIdle(cancelled)()
    expect(work).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(work).toHaveBeenCalledOnce()
    expect(cancelled).not.toHaveBeenCalled()
  })
})
