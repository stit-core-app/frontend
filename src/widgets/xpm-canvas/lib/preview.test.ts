import { event, flow, lane, makeMap, point, sizeOf, touch, trigger } from '../testing'
import { layoutMap, type MapLayout } from './layout'
import { drawPreview } from './preview'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const TOKENS: Record<string, string> = {
  '--map-paper': 'бумага',
  '--map-ink': 'тушь',
  '--map-note': 'заметка',
  '--map-zone': 'зона',
  '--map-corridor': 'коридор',
  '--map-lane-1': 'тон-1',
  '--map-lane-2': 'тон-2',
}

// Холст width × height px в документе, который рисует в журнал: вызов и его числа до сотых. Цвета карты — у самого
// холста.
function canvasOf(width: number, height: number) {
  const calls: string[] = []
  const text = (value: unknown) =>
    typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value)
  const log =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args.map(text)].join(' '))
    }
  const context = {
    ...Object.fromEntries(
      [
        'setTransform',
        'clearRect',
        'translate',
        'fillRect',
        'strokeRect',
        'setLineDash',
        'beginPath',
        'moveTo',
        'lineTo',
        'arc',
        'closePath',
        'fill',
        'stroke',
      ].map((name) => [name, log(name)]),
    ),
    set fillStyle(value: string) {
      calls.push(`fillStyle ${value}`)
    },
    set strokeStyle(value: string) {
      calls.push(`strokeStyle ${value}`)
    },
    set lineWidth(value: number) {
      calls.push(`lineWidth ${value}`)
    },
  }
  const canvas = document.createElement('canvas')
  Object.defineProperty(canvas, 'clientWidth', { value: width })
  Object.defineProperty(canvas, 'clientHeight', { value: height })
  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  for (const [name, value] of Object.entries(TOKENS)) canvas.style.setProperty(name, value)
  // цвета холст берёт из вычисленного стиля, а он есть только у элемента в документе
  document.body.append(canvas)
  onTestFinished(() => {
    canvas.remove()
  })
  return { canvas, calls }
}

// Ток 1 → Т1 и С1 → 2 — сплошной, Т1 → 2 — штриховой, 1 → 2 — взаимодействие; точка 2 — вне контроля.
const BASE = layoutMap(
  makeMap({
    lanes: [lane('a'), lane('b')],
    nodes: [
      point('1', 'a'),
      trigger('Т1', 'a'),
      point('2', 'b', { control: 'вне контроля' }),
      event('С1', 'b'),
    ],
    links: [
      flow('1', 'Т1'),
      flow('Т1', '2', { style: 'штриховая' }),
      touch('1', '2'),
      flow('С1', '2'),
    ],
  }),
  (key) => sizeOf(key),
  'overview',
)

// Раскладка, в которой есть только названное.
const only = (parts: Partial<MapLayout>): MapLayout => ({
  ...BASE,
  nodes: [],
  lines: [],
  legs: [],
  zones: [],
  corridors: [],
  ...parts,
})

// Что нарисовано между сменами штриха: штрих, сколько начато линий и сколько раз проведено.
function byDash(calls: string[]) {
  const groups: { dash: string; moves: number; strokes: number }[] = []
  for (const call of calls) {
    if (call.startsWith('setLineDash')) {
      groups.push({ dash: call.slice('setLineDash '.length), moves: 0, strokes: 0 })
    }
    const group = groups.at(-1)
    if (group && call.startsWith('moveTo')) group.moves += 1
    if (group && call === 'stroke') group.strokes += 1
  }
  return groups
}

const count = (calls: string[], name: string) => calls.filter((call) => call === name).length

describe('миниатюра карты', () => {
  it('вся карта по центру холста, в пикселях экрана; полосы дорожек — их тонами во всю ширину', () => {
    vi.stubGlobal('devicePixelRatio', 2)
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(canvas, only({}))
    const scale = Math.min(400 / BASE.width, 300 / BASE.height)
    const round = (value: number) => Math.round(value * 100) / 100

    expect([canvas.width, canvas.height]).toEqual([800, 600])
    expect(calls[0]).toBe('setTransform 2 0 0 2 0 0')
    expect(calls).toContain(
      `translate ${round((400 - BASE.width * scale) / 2)} ${round((300 - BASE.height * scale) / 2)}`,
    )
    expect(calls.filter((call) => call.startsWith('fillStyle тон'))).toEqual([
      'fillStyle тон-1',
      'fillStyle тон-2',
    ])
    expect(calls.filter((call) => call.startsWith('fillRect'))).toEqual(
      BASE.lanes.map(
        ({ top, bottom }) =>
          `fillRect 0 ${round(top * scale)} ${round(BASE.width * scale)} ${round((bottom - top) * scale)}`,
      ),
    )
  })

  it('зоны: серая — заливкой, белое пятно — бумагой со штриховым контуром; у открытого коридора — острие', () => {
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(
      canvas,
      only({
        zones: [
          { id: 'з1', unknown: false, lane: 'a', box: [1, 1, 3, 2] },
          { id: 'з2', unknown: true, lane: 'b', box: [4, 4, 6, 5] },
        ],
        corridors: [
          { id: 'к1', x0: 1, x1: 4, y: 3, open: false },
          { id: 'к2', x0: 5, x1: 7, y: 3, open: true },
        ],
      }),
    )
    const zones = calls.slice(calls.indexOf('fillStyle зона'), calls.indexOf('fillStyle коридор'))

    expect(
      zones.map((call) =>
        /^(fill|stroke)Style|^setLineDash/.test(call) ? call : call.split(' ')[0],
      ),
    ).toEqual([
      'fillStyle зона',
      'fillRect',
      'fillStyle бумага',
      'fillRect',
      'strokeStyle заметка',
      'setLineDash 3,2',
      'strokeRect',
    ])
    const corridors = calls
      .slice(calls.indexOf('fillStyle коридор'), calls.indexOf('strokeStyle тушь'))
      .join('\n')
      .split('beginPath')
      .slice(1)
    expect(corridors.map((path) => path.split('lineTo').length - 1)).toEqual([3, 4])
  })

  it('линии: ток — сплошной или штриховой, взаимодействие и ножки вех — точками', () => {
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(
      canvas,
      only({
        lines: BASE.lines,
        legs: [
          [
            [1, 1],
            [1, 2],
          ],
        ],
      }),
    )

    expect(BASE.lines).toHaveLength(4)
    expect(byDash(calls)).toEqual([
      { dash: '', moves: 2, strokes: 1 },
      { dash: '3,2', moves: 1, strokes: 1 },
      { dash: '1,2', moves: 2, strokes: 1 },
      { dash: '', moves: 0, strokes: 0 },
    ])
    expect(calls).toContain('strokeStyle тушь')
    expect(calls).toContain('lineWidth 1')
  })

  it('знаки: точка — кругом тушью; вне контроля, триггер и событие — бумагой с контуром', () => {
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(canvas, only({ nodes: BASE.nodes }))
    const signs = calls.slice(calls.lastIndexOf('setLineDash '))
    const scale = Math.min(400 / BASE.width, 300 / BASE.height)

    expect(signs.filter((call) => call.startsWith('arc'))).toHaveLength(2)
    expect(count(signs, 'closePath')).toBe(2)
    expect(count(signs, 'fillStyle тушь')).toBe(1)
    expect(count(signs, 'fillStyle бумага')).toBe(3)
    expect(count(signs, 'fill')).toBe(4)
    expect(count(signs, 'stroke')).toBe(3)
    expect(signs.find((call) => call.startsWith('arc'))).toContain(
      ` ${Math.round(0.5 * scale * 100) / 100} 0 6.28`,
    )
  })

  it('в маленьком холсте знак не мельче 1,5 px', () => {
    const { canvas, calls } = canvasOf(30, 20)
    drawPreview(canvas, only({ nodes: BASE.nodes }))

    expect(calls.find((call) => call.startsWith('arc'))).toContain(' 1.5 0 6.28')
  })

  it('холст без размера или без рисования — ничего не рисуется', () => {
    const empty = canvasOf(0, 300)
    drawPreview(empty.canvas, BASE)
    expect(empty.calls).toEqual([])

    const blind = document.createElement('canvas')
    Object.defineProperty(blind, 'clientWidth', { value: 400 })
    Object.defineProperty(blind, 'clientHeight', { value: 300 })
    vi.spyOn(blind, 'getContext').mockReturnValue(null)
    drawPreview(blind, BASE)
    expect(blind.width).not.toBe(400)
  })
})
