import { changeDay } from './day'

describe('changeDay', () => {
  it('день правки словами — по дате в строке, без сдвига часовым поясом', () => {
    expect(changeDay('2026-11-30T23:30:00-05:00')).toBe('30 ноября')
    expect(changeDay('2026-01-01T00:10:00+03:00')).toBe('1 января')
  })

  it('строка без даты в начале — как пришла', () => {
    expect(changeDay('недавно')).toBe('недавно')
  })
})
