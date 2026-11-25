// Тест, который не идёт, роняет прогон в любой форме: каждый — строка «Тест не идёт» в expected.json.
describe('цепочка', () => {
  it.skip('it.skip', () => {
    expect(1).toBe(1)
  })
  test.skip.each([[1]])('test.skip.each %s', (n) => {
    expect(n).toBe(1)
  })
  it.concurrent.todo('it.concurrent.todo')
  it.todo('it.todo')
  it.skipIf(true)('it.skipIf(true)', () => {
    expect(1).toBe(1)
  })
  it.runIf(false)('it.runIf(false)', () => {
    expect(1).toBe(1)
  })
})

describe('опция', () => {
  it('{ skip: true }', { skip: true }, () => {
    expect(1).toBe(1)
  })
  it('{ todo: true }', { todo: true }, () => {
    expect(1).toBe(1)
  })
})

describe('из тела', () => {
  it('ctx.skip()', (ctx) => {
    ctx.skip()
    expect(1).toBe(1)
  })
  it('skip(true) из контекста', ({ skip }) => {
    skip(true)
    expect(1).toBe(1)
  })
})

describe.skip('describe.skip', () => {
  it('внутри', () => {
    expect(1).toBe(1)
  })
})

it('идёт', () => {
  expect(1).toBe(1)
})
