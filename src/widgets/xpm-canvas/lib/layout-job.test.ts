import { flow, makeMap, point } from '../testing'
import type { Size } from './geometry'
import { Layout, layoutMap } from './layout'
import { layOutJob } from './layout-job'
import { pack } from './layout-memory'

const MAP = makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2', { label: 'да' })] })
const SIZES = new Map<string, Size>([['line:0', [3, 0.75]]])

afterEach(() => vi.restoreAllMocks())

it('считает раскладку по размерам текстов и отдаёт её без узлов карты', () => {
  const layout = layoutMap(MAP, (key) => SIZES.get(key) ?? [0, 0], 'overview')

  expect(layOutJob({ key: 'к', map: MAP, sizes: SIZES, level: 'overview' })).toEqual({
    key: 'к',
    layout: pack(layout),
  })
})

it('сбой раскладки — ответ с текстом ошибки, а не исключение', () => {
  vi.spyOn(Layout.prototype, 'result').mockImplementation(() => {
    throw new Error('столбцы ходят по кругу')
  })

  expect(layOutJob({ key: 'к', map: MAP, sizes: SIZES, level: 'details' })).toEqual({
    key: 'к',
    error: 'Error: столбцы ходят по кругу',
  })
})
