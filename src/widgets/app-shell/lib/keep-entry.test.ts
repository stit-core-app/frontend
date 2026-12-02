import { keepEntry } from './keep-entry'

const go = vi.spyOn(History.prototype, 'go').mockImplementation(() => undefined)
const own = () => Object.hasOwn(window.history, 'go')
const standOn = (index: number) => window.history.replaceState({ __TSR_index: index }, '')

afterEach(() => {
  go.mockClear()
  window.history.replaceState(null, '')
})

describe('keepEntry: отказ от перехода по истории возвращает запись, с которой уходили', () => {
  it('«Вперёд»: шаг роутера go(1) становится шагом назад', () => {
    standOn(4)
    keepEntry(3)
    window.history.go(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(-1)
    expect(own()).toBe(false)
  })

  it('прыжок на три записи назад возвращается тремя шагами вперёд, «Назад» — одним', () => {
    standOn(2)
    keepEntry(5)
    window.history.go(1)
    standOn(4)
    keepEntry(5)
    window.history.go(1)
    expect(go.mock.calls).toEqual([[3], [1]])
  })

  it('ссылка браузер не сдвигает, а запись без отметки роутера — не его: шаг не подменяется', () => {
    standOn(3)
    keepEntry(3)
    expect(own()).toBe(false)
    window.history.replaceState({ key: 'чужая' }, '')
    keepEntry(3)
    expect(own()).toBe(false)
  })

  it('подмена живёт до конца задачи: дальше шаги истории — свои', async () => {
    standOn(4)
    keepEntry(3)
    expect(own()).toBe(true)
    await new Promise((done) => setTimeout(done))
    expect(own()).toBe(false)
    window.history.go(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(1)
  })
})
