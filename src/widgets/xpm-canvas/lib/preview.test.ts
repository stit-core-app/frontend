import { event, flow, lane, makeMap, point, sizeOf, touch, trigger } from '../testing'
import { channelChip } from './channels'
import { layoutMap, type MapLayout } from './layout'
import { buildModel } from './model'
import { drawPreview, previewFrame, previewWords } from './preview'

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
        'save',
        'restore',
        'scale',
        'fillText',
      ].map((name) => [name, log(name)]),
    ),
    // ширина текста — по 10 px на знак
    measureText: (value: string) => ({ width: value.length * 10 }),
    set font(value: string) {
      calls.push(`font ${value}`)
    },
    set textBaseline(value: string) {
      calls.push(`textBaseline ${value}`)
    },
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
const MAP = makeMap({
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
})
const BASE = layoutMap(MAP, (key) => sizeOf(key), 'overview')
const WORDS = previewWords(buildModel(MAP))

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

// Короткая карта 10 × 8 d: две дорожки по 4 d, без знаков и линий.
const SHORT = only({
  width: 10,
  height: 8,
  lanes: [
    { id: 'a', top: 0, bottom: 4 },
    { id: 'b', top: 4, bottom: 8 },
  ],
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
  it('короткая карта — не крупнее, чем открывается, по центру холста, в пикселях экрана; полосы дорожек — их тонами во всю ширину карты', () => {
    vi.stubGlobal('devicePixelRatio', 2)
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(canvas, SHORT, WORDS)

    expect([canvas.width, canvas.height]).toEqual([800, 600])
    expect(calls[0]).toBe('setTransform 2 0 0 2 0 0')
    // 75 % — 24 px на d: карта 240 × 192 посреди холста 400 × 300
    expect(calls).toContain('translate 80 54')
    expect(calls.filter((call) => call.startsWith('fillStyle тон'))).toEqual([
      'fillStyle тон-1',
      'fillStyle тон-2',
    ])
    expect(calls.filter((call) => call.startsWith('fillRect'))).toEqual([
      'fillRect 0 0 240 96',
      'fillRect 0 96 240 96',
    ])
  })

  it('кадр — во весь холст по высоте; карта у́же кадра — целиком, по центру', () => {
    const { canvas, calls } = canvasOf(40, 30)
    drawPreview(canvas, { ...SHORT, width: 2 }, WORDS)

    // кадр 2 × 8 d в холсте 40 × 30 — 3,75 px на d
    expect(calls).toContain('translate 16.25 0')
    expect(calls.filter((call) => call.startsWith('fillRect'))).toEqual([
      'fillRect 0 0 7.5 15',
      'fillRect 0 15 7.5 15',
    ])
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
      WORDS,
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
      WORDS,
    )

    expect(BASE.lines).toHaveLength(4)
    expect(byDash(calls)).toEqual([
      { dash: '', moves: 2, strokes: 1 },
      { dash: '3,2', moves: 1, strokes: 1 },
      { dash: '1,2', moves: 2, strokes: 1 },
      // острия трёх линий тока
      { dash: '', moves: 3, strokes: 0 },
    ])
    expect(calls).toContain('strokeStyle тушь')
    expect(calls).toContain('lineWidth 1')
  })

  it('знаки: точка — кругом тушью; вне контроля, триггер и событие — бумагой с контуром', () => {
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(canvas, only({ nodes: BASE.nodes }), WORDS)
    const signs = calls.slice(calls.lastIndexOf('setLineDash '), calls.indexOf('save'))
    const frame = previewFrame(BASE, 400 / 300)
    // не крупнее 75 % — 24 px на d
    const scale = Math.min(400 / frame.width, 300 / frame.height, 24)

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

  it('карта шире холста — от её левого края: начало карты у левого края холста, правее — обрез', () => {
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(canvas, { ...SHORT, width: 100 }, WORDS)

    expect(calls).toContain('translate 0 54')
  })

  it('кадр — первый вид: по высоте этапы и дорожки до шести с первой, по ширине — от левого края в пропорции холста; узкая карта — целиком', () => {
    const lanes = Array.from({ length: 8 }, (_, index) => ({
      id: `d${index}`,
      top: 2 + 4 * index,
      bottom: 6 + 4 * index,
    }))
    const wide = { ...BASE, width: 300, height: 34, lanes }

    expect(previewFrame(wide, 1.5)).toEqual({ width: 39, height: 26 })
    expect(previewFrame({ ...wide, width: 20 }, 1.5)).toEqual({ width: 20, height: 26 })
    expect(previewFrame({ ...wide, lanes: lanes.slice(0, 2) }, 1.5)).toEqual({
      width: 15,
      height: 10,
    })
  })

  it('подписи — как на общем виде: имя дорожки, этап прописными, имя точки и плашка канала словом в рамке', () => {
    const map = makeMap({
      lanes: [lane('a', { name: 'Пациент' })],
      stages: [{ id: 'э1', name: 'Выбор', from: '1' }],
      nodes: [point('1', 'a', { channels: ['mail'] })],
      channels: [{ id: 'mail', name: 'Почта' }],
    })
    const { canvas, calls } = canvasOf(400, 300)
    drawPreview(
      canvas,
      layoutMap(map, (key) => sizeOf(key), 'overview'),
      previewWords(buildModel(map)),
    )
    const texts = calls
      .filter((call) => call.startsWith('fillText '))
      .map((call) => call.split(' ')[1])

    expect(texts).toEqual([
      'Пациент',
      'ВЫБОР',
      'Точка',
      channelChip({ id: 'mail', name: 'Почта' }).word.split(' ')[0],
    ])
    expect(calls.filter((call) => call.startsWith('strokeRect'))).toHaveLength(1)
  })

  it('в маленьком холсте знак не мельче 1,5 px', () => {
    const { canvas, calls } = canvasOf(30, 20)
    drawPreview(canvas, only({ nodes: BASE.nodes }), WORDS)

    expect(calls.find((call) => call.startsWith('arc'))).toContain(' 1.5 0 6.28')
  })

  it('холст без размера или без рисования — ничего не рисуется', () => {
    const empty = canvasOf(0, 300)
    drawPreview(empty.canvas, BASE, WORDS)
    expect(empty.calls).toEqual([])

    const blind = document.createElement('canvas')
    Object.defineProperty(blind, 'clientWidth', { value: 400 })
    Object.defineProperty(blind, 'clientHeight', { value: 300 })
    vi.spyOn(blind, 'getContext').mockReturnValue(null)
    drawPreview(blind, BASE, WORDS)
    expect(blind.width).not.toBe(400)
  })
})
