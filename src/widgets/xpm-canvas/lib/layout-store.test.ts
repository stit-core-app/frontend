import { flow, makeMap, point } from '../testing'
import { layoutMap } from './layout'
import { pack } from './layout-memory'
import { LayoutStore } from './layout-store'

// Ответ запроса IndexedDB — следующей задачей, как у настоящей: успех или отказ (ошибка null — отказ без описания).
// upgrade — база открывается впервые: до успеха — onupgradeneeded.
class FakeRequest<T> {
  result: T
  error: DOMException | null = null
  onsuccess: (() => void) | null = null
  onerror: (() => void) | null = null
  onupgradeneeded: (() => void) | null = null

  constructor(result: T, failure?: DOMException | null, upgrade = false) {
    this.result = result
    setTimeout(() => {
      if (failure === undefined) {
        if (upgrade) this.onupgradeneeded?.()
        this.onsuccess?.()
        return
      }
      this.error = failure
      this.onerror?.()
    }, 0)
  }
}

// IndexedDB без браузера: одно хранилище в памяти; failures — какие запросы откажут и с какой ошибкой.
function fakeIndexedDB(failures = new Map<string, DOMException | null>()) {
  const rows = new Map<string, unknown>()
  const created: string[] = []
  const reply = <T>(name: string, result: T, effect?: () => void) => {
    if (failures.has(name)) return new FakeRequest(result, failures.get(name) ?? null)
    effect?.()
    return new FakeRequest(result, undefined, name === 'open' && created.length === 0)
  }
  const store = {
    get: (key: string) => reply('get', rows.get(key)),
    put: (value: unknown, key: string) => reply('put', key, () => rows.set(key, value)),
    count: () => reply('count', rows.size),
    clear: () => reply('clear', undefined, () => rows.clear()),
  }
  const database = {
    transaction: () => ({ objectStore: () => store }),
    createObjectStore: (name: string) => created.push(name),
  }
  vi.stubGlobal('indexedDB', { open: () => reply('open', database) })
  return { rows, created }
}

const MAP = makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2', { label: 'да' })] })
const LAYOUT = pack(layoutMap(MAP, () => [2, 1]))

afterEach(() => vi.unstubAllGlobals())

it('раскладку хранит под версией кода: та же версия её находит, другая — нет', async () => {
  const { rows, created } = fakeIndexedDB()
  await new LayoutStore('v1').keep('к', LAYOUT)

  await expect(new LayoutStore('v1').recall('к')).resolves.toEqual(LAYOUT)
  await expect(new LayoutStore('v2').recall('к')).resolves.toBeUndefined()
  expect([...rows.keys()]).toEqual(['v1 к'])
  expect(created).toEqual(['layouts'])
})

it('запись не той формы — раскладки нет', async () => {
  const { rows } = fakeIndexedDB()
  rows.set('v1 к', { level: 'details', nodes: 'нет' })

  await expect(new LayoutStore('v1').recall('к')).resolves.toBeUndefined()
})

it('раскладок 64 — хранилище очищается целиком, потом пишется новая', async () => {
  const { rows } = fakeIndexedDB()
  for (let index = 0; index < 64; index += 1) rows.set(`v1 ${index}`, LAYOUT)
  await new LayoutStore('v1').keep('к', LAYOUT)

  expect([...rows.keys()]).toEqual(['v1 к'])
})

it('запрос к хранилищу отказал — раскладки нет, запись молча не делается', async () => {
  const { rows } = fakeIndexedDB(
    new Map([
      ['get', new DOMException('чтение')],
      ['put', null],
    ]),
  )
  const store = new LayoutStore('v1')

  await expect(store.keep('к', LAYOUT)).resolves.toBeUndefined()
  await expect(store.recall('к')).resolves.toBeUndefined()
  expect(rows.size).toBe(0)
})

it('хранилище не открылось или IndexedDB в браузере нет — раскладки нет', async () => {
  fakeIndexedDB(new Map([['open', new DOMException('доступ')]]))

  await expect(new LayoutStore('v1').recall('к')).resolves.toBeUndefined()
  vi.stubGlobal('indexedDB', undefined)
  await expect(new LayoutStore('v1').recall('к')).resolves.toBeUndefined()
})
