// Законно: describe.each идёт целиком.
describe.each([
  [1, 2],
  [2, 3],
])('describe.each %i', (value, next) => {
  it('идёт', () => {
    expect(value + 1).toBe(next)
  })
})
