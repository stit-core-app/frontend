import '@testing-library/jest-dom/vitest'

// Тест, пропущенный из тела (`ctx.skip()`), не проверяет ничего и проходит зелёным, как `.skip`.
beforeEach((context) => {
  vi.spyOn(context, 'skip').mockImplementation(() => {
    throw new Error(
      'Тест не идёт: ctx.skip() пропускает его молча — напиши проверку или убери тест.',
    )
  })
})
