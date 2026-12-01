import { flow, makeMap, point } from '../testing'
import type { Point } from './geometry'
import type { Line } from './layout'
import { buildModel } from './model'
import { dashArray, linePaths, roundedPath } from './paths'

const [wire] = buildModel(
  makeMap({ nodes: [point('1'), point('2')], links: [flow('1', '2')] }),
).wires

function lineOf(points: Point[], more: Partial<Line> = {}): Line {
  if (!wire) throw new Error('линии нет')
  return { wire, points, arrow: false, gap: null, ...more }
}

describe('контур линии', () => {
  it('прямые углы скруглены на 0,5 d в сторону поворота', () => {
    expect(
      roundedPath([
        [0, 0],
        [4, 0],
        [4, 3],
        [8, 3],
      ]),
    ).toBe('M0 0L3.5 0A0.5 0.5 0 0 1 4 0.5L4 2.5A0.5 0.5 0 0 0 4.5 3L8 3')
  })

  it('короткий отрезок скругляется на половину длины', () => {
    expect(
      roundedPath([
        [0, 0],
        [4, 0],
        [4, 0.6],
      ]),
    ).toBe('M0 0L3.7 0A0.3 0.3 0 0 1 4 0.3L4 0.6')
  })

  it('наклонный излом не скругляется', () => {
    expect(
      roundedPath([
        [0, 0],
        [2, 3],
        [2, 6],
      ]),
    ).toBe('M0 0L2 3L2 6')
  })
})

describe('штрих', () => {
  it('0,7 через 0,5, когда линия делится нацело', () => {
    expect(
      dashArray([
        [0, 0],
        [3.1, 0],
      ]),
    ).toBe('0.7 0.5')
  })

  it('растянут, чтобы линия кончалась целым штрихом; короткая линия — один штрих', () => {
    expect(
      dashArray([
        [0, 0],
        [3.41, 0],
      ]),
    ).toBe('0.77 0.55')
    expect(
      dashArray([
        [0, 0],
        [0.35, 0],
      ]),
    ).toBe('0.35 0.25')
  })

  it('длина считается по скруглённым углам', () => {
    // 3 + 3 без двух отрезков 0,5 и с дугой радиуса 0,5
    expect(
      dashArray([
        [0, 0],
        [3, 0],
        [3, 3],
      ]),
    ).toBe('0.7363 0.5259')
  })
})

describe('куски линии', () => {
  it('наконечник стоит у знака, линия кончается у его основания', () => {
    expect(
      linePaths(
        lineOf(
          [
            [0, 1],
            [5, 1],
          ],
          { arrow: true },
        ),
      ),
    ).toEqual({
      parts: [
        [
          [0, 1],
          [4.5, 1],
        ],
      ],
      arrow: 'M5 1L4.5 1.225L4.5 0.775Z',
    })
    expect(
      linePaths(
        lineOf(
          [
            [2, 0],
            [2, 5],
          ],
          { arrow: true },
        ),
      ).arrow,
    ).toBe('M2 5L1.775 4.5L2.225 4.5Z')
  })

  it('линия без направления — без наконечника', () => {
    expect(
      linePaths(
        lineOf([
          [2, 0],
          [2, 5],
        ]),
      ),
    ).toEqual({
      parts: [
        [
          [2, 0],
          [2, 5],
        ],
      ],
      arrow: '',
    })
  })

  it('подпись в горизонтали разрывает линию с зазором 0,25, в вертикали — 0,1', () => {
    const level = lineOf(
      [
        [0, 1],
        [10, 1],
      ],
      { gap: { segment: 0, box: [4, 0.5, 6, 1.5] } },
    )
    const plumb = lineOf(
      [
        [0, 0],
        [2, 0],
        [2, 10],
      ],
      {
        gap: { segment: 1, box: [1, 4, 3, 5] },
      },
    )

    expect(linePaths(level).parts.map(roundedPath)).toEqual(['M0 1L3.75 1', 'M6.25 1L10 1'])
    expect(linePaths(plumb).parts.map(roundedPath)).toEqual([
      'M0 0L1.5 0A0.5 0.5 0 0 1 2 0.5L2 3.9',
      'M2 5.1L2 10',
    ])
  })

  it('подпись ветки у самого знака — остаётся только кусок после неё', () => {
    const line = lineOf(
      [
        [0, 1],
        [10, 1],
      ],
      { gap: { segment: 0, box: [0.2, 0.5, 3, 1.5] } },
    )

    expect(linePaths(line).parts).toEqual([
      [
        [3.25, 1],
        [10, 1],
      ],
    ])
  })

  it('подпись не на линии её не разрывает', () => {
    const line = lineOf(
      [
        [0, 1],
        [10, 1],
      ],
      { gap: { segment: 0, box: [4, 3, 6, 4] } },
    )

    expect(linePaths(line).parts).toEqual([
      [
        [0, 1],
        [10, 1],
      ],
    ])
  })
})
