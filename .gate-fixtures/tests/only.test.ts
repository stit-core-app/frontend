// allowOnly: false — забытый .only роняет прогон, а не выключает соседей молча.
it.only('only', () => {
  expect(1).toBe(1)
})
it('другой', () => {
  expect(1).toBe(1)
})
