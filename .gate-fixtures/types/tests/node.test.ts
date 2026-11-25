it('видит глобалы Vitest, но не Node', () => {
  expect(process.env.CI).toBeUndefined()
})
