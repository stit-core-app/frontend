import { flow, lane, makeMap, point } from '../testing'
import { type LayoutRequest, layOutJob } from './layout-job'

// Очередь и воркер у модуля свои: каждый тест берёт его заново.
const fresh = async () => (await import('./preview-queue')).previewLayout

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

const request = (tag: string): LayoutRequest => ({
  key: `ключ ${tag}`,
  map: makeMap({
    lanes: [lane('a')],
    nodes: [point(`${tag}1`), point(`${tag}2`)],
    links: [flow(`${tag}1`, `${tag}2`)],
  }),
  sizes: new Map(),
  level: 'overview',
})

// Воркер раскладки без потока: запросы копит, отвечает и падает по команде теста.
function workers() {
  const made: FakeWorker[] = []
  class FakeWorker extends EventTarget {
    readonly posted: LayoutRequest[] = []
    readonly terminate = vi.fn()
    constructor() {
      super()
      made.push(this)
    }
    postMessage(asked: LayoutRequest) {
      this.posted.push(asked)
    }
    answer() {
      const asked = this.posted.at(-1)
      if (asked) this.dispatchEvent(new MessageEvent('message', { data: layOutJob(asked) }))
    }
    fail(message: string) {
      this.dispatchEvent(new ErrorEvent('error', { message, cancelable: true }))
    }
  }
  vi.stubGlobal('Worker', FakeWorker)
  return made
}

describe('очередь раскладок миниатюр', () => {
  it('без воркера — раскладка общего вида сразу; ненужная — без расчёта', async () => {
    const previewLayout = await fresh()

    await expect(previewLayout(request('а'), () => true)).resolves.toMatchObject({
      key: 'ключ а',
      layout: { level: 'overview' },
    })
    await expect(previewLayout(request('б'), () => false)).resolves.toBeNull()
  })

  it('с воркером — по очереди и одним воркером: следующая ждёт ответа на прежнюю', async () => {
    const made = workers()
    const previewLayout = await fresh()

    const first = previewLayout(request('а'), () => true)
    const second = previewLayout(request('б'), () => true)
    await vi.waitFor(() => expect(made[0]?.posted).toHaveLength(1))
    made[0]?.answer()

    await expect(first).resolves.toMatchObject({ key: 'ключ а', layout: { level: 'overview' } })
    await vi.waitFor(() => expect(made[0]?.posted).toHaveLength(2))
    made[0]?.answer()
    await expect(second).resolves.toMatchObject({ key: 'ключ б' })
    expect(made).toHaveLength(1)
  })

  it('расчёт упал — очередь идёт дальше; ненужная к своей очереди пропускается', async () => {
    const made = workers()
    const previewLayout = await fresh()
    let wanted = true

    const first = previewLayout(request('а'), () => true)
    const skipped = previewLayout(request('б'), () => wanted)
    const third = previewLayout(request('в'), () => true)
    await vi.waitFor(() => expect(made[0]?.posted).toHaveLength(1))
    wanted = false
    made[0]?.fail('сбой')

    await expect(first).resolves.toEqual({ key: 'ключ а', error: 'сбой' })
    await expect(skipped).resolves.toBeNull()
    await vi.waitFor(() => expect(made[1]?.posted).toHaveLength(1))
    expect(made[1]?.posted[0]?.key).toBe('ключ в')
    made[1]?.answer()
    await expect(third).resolves.toMatchObject({ key: 'ключ в' })
  })
})
