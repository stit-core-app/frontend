import { answeredWhen } from './when'

describe('answeredWhen', () => {
  const now = new Date(2026, 11, 3, 18, 0)

  it('сегодня — словом и время по часам устройства', () => {
    expect(answeredWhen(new Date(2026, 11, 3, 9, 5).toISOString(), now)).toBe('сегодня, 09:05')
  })

  it('другой день — датой и временем', () => {
    expect(answeredWhen(new Date(2026, 11, 2, 23, 59).toISOString(), now)).toBe('2 декабря, 23:59')
  })

  it('время не разобрать — строкой, как пришло', () => {
    expect(answeredWhen('вчера', now)).toBe('вчера')
  })
})
