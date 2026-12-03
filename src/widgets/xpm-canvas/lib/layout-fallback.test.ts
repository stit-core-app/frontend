import { flow, makeMap, point } from '../testing'

// Загруженный код у модуля свой, а опора тестов холста грузит его заранее: тест берёт модуль заново.
beforeEach(() => vi.resetModules())

it('код запасного пути грузится, когда нужен; загруженный считает сразу', async () => {
  const { loadedJob, loadJob } = await import('./layout-fallback')
  expect(loadedJob()).toBeNull()

  const job = await loadJob()
  expect(loadedJob()).toBe(job)
  await expect(loadJob()).resolves.toBe(job)
  expect(
    job({
      key: 'к',
      map: makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2')] }),
      sizes: new Map(),
      level: 'overview',
    }),
  ).toMatchObject({ key: 'к', layout: { level: 'overview' } })
})
