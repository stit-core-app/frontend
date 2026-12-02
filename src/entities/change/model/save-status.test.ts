import { useSaveStatus, writtenTime } from './save-status'

describe('useSaveStatus', () => {
  it('до первой правки записи нет; состояние меняет setStatus', () => {
    expect(useSaveStatus.getState().status).toEqual({ kind: 'idle' })

    const written = { kind: 'written', at: new Date(2026, 0, 2, 9, 5) } as const
    useSaveStatus.getState().setStatus(written)

    expect(useSaveStatus.getState().status).toEqual(written)
  })
})

describe('writtenTime', () => {
  it.each([
    [9, 5, '09:05'],
    [23, 42, '23:42'],
    [0, 0, '00:00'],
  ])('%i ч %i мин — «%s»', (hours, minutes, text) => {
    expect(writtenTime(new Date(2026, 0, 2, hours, minutes, 59))).toBe(text)
  })
})
