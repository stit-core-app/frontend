import { flow, makeMap, point } from '../testing'
import { layoutMap } from './layout'
import type { LayoutAnswer, LayoutRequest } from './layout-job'
import { pack, remembered } from './layout-memory'
import { LayoutRunner, layoutWorker, reckon } from './layout-runner'

// Воркер без потока: запросы копит, ответ даёт тест.
class FakeWorker extends EventTarget {
  readonly posted: LayoutRequest[] = []
  terminated = false

  postMessage(request: LayoutRequest) {
    this.posted.push(request)
  }

  terminate() {
    this.terminated = true
  }

  reply(answer: LayoutAnswer) {
    this.dispatchEvent(new MessageEvent('message', { data: answer }))
  }

  fail(message: string) {
    this.dispatchEvent(new ErrorEvent('error', { message, cancelable: true }))
  }
}

const MAP = makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2')] })
const ask = (key: string): LayoutRequest => ({ key, map: MAP, sizes: new Map(), level: 'details' })
const answer = (key: string): LayoutAnswer => ({ key, error: 'проверка' })

function setup() {
  const workers: FakeWorker[] = []
  const runner = new LayoutRunner(() => {
    const worker = new FakeWorker()
    workers.push(worker)
    return worker as unknown as Worker
  })
  return { runner, workers }
}

afterEach(() => vi.unstubAllGlobals())

it('запрос уходит воркеру, ответ на него — ответ запроса; свободный воркер берёт и следующий', async () => {
  const { runner, workers } = setup()
  const first = runner.run(ask('a'))
  workers[0]?.reply(answer('a'))
  await expect(first).resolves.toEqual(answer('a'))
  const second = runner.run(ask('b'))
  workers[0]?.reply(answer('b'))

  await expect(second).resolves.toEqual(answer('b'))
  expect(workers).toHaveLength(1)
  expect(workers[0]?.posted.map(({ key }) => key)).toEqual(['a', 'b'])
})

it('тот же ключ, пока считается, — тот же ответ без нового запроса', () => {
  const { runner, workers } = setup()

  expect(runner.run(ask('a'))).toBe(runner.run(ask('a')))
  expect(workers[0]?.posted).toHaveLength(1)
})

it('новый запрос, пока считается прежний, останавливает воркер: прежний — null, новый — в новом воркере', async () => {
  const { runner, workers } = setup()
  const first = runner.run(ask('a'))
  const second = runner.run(ask('b'))
  workers[0]?.reply(answer('a'))
  workers[1]?.reply(answer('a'))
  workers[1]?.reply(answer('b'))

  await expect(first).resolves.toBeNull()
  await expect(second).resolves.toEqual(answer('b'))
  expect(workers[0]?.terminated).toBe(true)
})

it('воркер упал — ответ со сбоем; следующий запрос поднимает новый воркер', async () => {
  const { runner, workers } = setup()
  const first = runner.run(ask('a'))
  workers[0]?.fail('нет памяти')

  await expect(first).resolves.toEqual({ key: 'a', error: 'нет памяти' })
  expect(workers[0]?.terminated).toBe(true)
  void runner.run(ask('b'))
  expect(workers).toHaveLength(2)
})

it('stop останавливает воркер, а ответ запроса — null', async () => {
  const { runner, workers } = setup()
  const first = runner.run(ask('a'))
  runner.stop()

  await expect(first).resolves.toBeNull()
  expect(workers[0]?.terminated).toBe(true)
})

it('воркер раскладки — модуль рядом, как модуль', () => {
  const made = vi.fn()
  vi.stubGlobal(
    'Worker',
    class {
      constructor(url: URL, options: WorkerOptions) {
        made(url.pathname, options)
      }
    },
  )
  layoutWorker()

  expect(made).toHaveBeenCalledWith(expect.stringContaining('layout.worker'), { type: 'module' })
})

describe('раскладка из памяти браузера или из воркера', () => {
  const LAYOUT = pack(layoutMap(MAP, () => [2, 1]))
  const store = (kept?: typeof LAYOUT) => ({
    recall: vi.fn(() => Promise.resolve(kept)),
    keep: vi.fn(() => Promise.resolve()),
  })

  it('есть в браузере — воркер не спрашивают, раскладка — и в память вкладки', async () => {
    const { runner, workers } = setup()
    const kept = store(LAYOUT)

    await expect(reckon(runner, kept, ask('браузер'), () => true)).resolves.toEqual({
      key: 'браузер',
      layout: LAYOUT,
    })
    expect(workers).toHaveLength(0)
    expect(remembered('браузер')).toBe(LAYOUT)
  })

  it('нет — считает воркер; посчитанная — в память вкладки и браузера, сбой — никуда', async () => {
    const { runner, workers } = setup()
    const kept = store()
    const counted = reckon(runner, kept, ask('воркер'), () => true)
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(1))
    workers[0]?.reply({ key: 'воркер', layout: LAYOUT })

    await expect(counted).resolves.toEqual({ key: 'воркер', layout: LAYOUT })
    expect(remembered('воркер')).toBe(LAYOUT)
    expect(kept.keep).toHaveBeenCalledWith('воркер', LAYOUT)
    const failed = reckon(runner, kept, ask('сбой'), () => true)
    await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(2))
    workers[0]?.reply(answer('сбой'))
    await expect(failed).resolves.toEqual(answer('сбой'))
    expect(remembered('сбой')).toBeUndefined()
    expect(kept.keep).toHaveBeenCalledOnce()
  })

  it('пока читали память браузера, пришёл новый запрос — воркер не трогают', async () => {
    const { runner, workers } = setup()
    const late = await Promise.race([
      reckon(runner, null, ask('поздно'), () => false),
      new Promise((done) => setTimeout(() => done('ждёт воркер'), 50)),
    ])

    expect(late).toBeNull()
    expect(workers).toHaveLength(0)
  })
})
