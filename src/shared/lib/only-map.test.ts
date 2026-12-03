import { act, renderHook } from '@testing-library/react'
import { setOnlyMap, settleOnlyMap, useOnlyMap, useOnlyMapStep } from './only-map'

afterEach(() =>
  act(() => {
    setOnlyMap(false)
    settleOnlyMap()
  }),
)

describe('«Только карта»', () => {
  it('по умолчанию выключено; включение и выключение идут шагами движения, которое ведёт оболочка', () => {
    const { result: step } = renderHook(() => useOnlyMapStep())
    const { result: on } = renderHook(() => useOnlyMap())
    expect([step.current, on.current]).toEqual(['off', false])

    act(() => setOnlyMap(true))
    expect([step.current, on.current]).toEqual(['in', true])
    act(() => settleOnlyMap())
    expect([step.current, on.current]).toEqual(['on', true])
    act(() => setOnlyMap(true))
    expect(step.current).toBe('on')

    act(() => setOnlyMap(false))
    expect([step.current, on.current]).toEqual(['out', false])
    act(() => settleOnlyMap())
    expect(step.current).toBe('off')
    act(() => settleOnlyMap())
    act(() => setOnlyMap(false))
    expect(step.current).toBe('off')
  })

  it('нажали посреди движения — оно идёт обратно', () => {
    const { result: step } = renderHook(() => useOnlyMapStep())
    act(() => setOnlyMap(true))
    act(() => setOnlyMap(false))
    expect(step.current).toBe('out')
    act(() => setOnlyMap(true))
    expect(step.current).toBe('in')
  })
})
