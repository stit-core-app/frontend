// Тест, который ждёт падения, зелёный, пока его проверка падает: .fails в любой форме роняет прогон, как пропуск.
it.fails('it.fails', () => {
  expect(1).toBe(2)
})

it('{ fails: true }', { fails: true }, () => {
  expect(1).toBe(2)
})

test.fails.each([[1]])('test.fails.each %s', (n) => {
  expect(n).toBe(2)
})
