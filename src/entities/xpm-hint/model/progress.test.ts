import { useLessonProgress } from './progress'

beforeEach(() => {
  useLessonProgress.setState({ done: [], places: {} })
})

describe('пройденное и место в статье', () => {
  it('статья отмечается пройденной один раз', () => {
    const { markDone } = useLessonProgress.getState()

    markDone('one')
    markDone('two')
    markDone('one')

    expect(useLessonProgress.getState().done).toEqual(['one', 'two'])
  })

  it('место — своё у каждой статьи, новое заменяет прежнее', () => {
    const { rememberPlace } = useLessonProgress.getState()

    rememberPlace('one', 120)
    rememberPlace('two', 40)
    rememberPlace('one', 300)

    expect(useLessonProgress.getState().places).toEqual({ one: 300, two: 40 })
  })

  it('браузер помнит пройденное и места между открытиями кабинета', () => {
    useLessonProgress.getState().markDone('one')
    useLessonProgress.getState().rememberPlace('one', 64)

    expect(JSON.parse(localStorage.getItem('app.learning.v1') ?? '{}')).toMatchObject({
      state: { done: ['one'], places: { one: 64 } },
    })
  })
})
