import { flow, makeMap, point } from '../testing'
import { type LayoutRequest, layOutJob } from './layout-job'

it('воркер на запрос отвечает расчётом раскладки', async () => {
  const post = vi.spyOn(self, 'postMessage').mockImplementation(() => undefined)
  await import('./layout.worker')
  const request: LayoutRequest = {
    key: 'к',
    map: makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2')] }),
    sizes: new Map(),
    level: 'details',
  }
  self.dispatchEvent(new MessageEvent('message', { data: request }))

  expect(post).toHaveBeenCalledWith(layOutJob(request))
})
