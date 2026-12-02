import { flow, makeMap, point } from '../testing'
import { nodeOrder } from './order'

it('узлы слева направо по столбцам холста, в столбце — по порядку файла', () => {
  const map = makeMap({
    nodes: [point('3'), point('1'), point('2', 'b')],
    links: [flow('1', '3'), flow('1', '2')],
  })

  expect(nodeOrder(map)).toEqual(['1', '3', '2'])
})
