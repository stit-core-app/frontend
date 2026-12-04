import { type XpmMap, XpmMapSchema } from '@/entities/xpm-map'
import {
  canChoose,
  channelCount,
  channelDirs,
  filterView,
  hasChoice,
  hasFilter,
  lineLit,
  liveChoices,
  readChoices,
  toggleChannel,
  toggleChoice,
  usedChannels,
  writeChoices,
} from './filter'

const node = (id: string, more: Record<string, unknown> = {}) => ({
  id,
  type: 'point',
  lane: 'a',
  name: `Точка ${id}`,
  ...more,
})

const mapOf = (nodes: Record<string, unknown>[]): XpmMap =>
  XpmMapSchema.parse({
    xpm: 4,
    map: { name: 'Карта', modality: 'как есть', status: 'draft' },
    lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
    channels: [
      { id: 'site', name: 'Сайт' },
      { id: 'phone', name: 'Телефон' },
      { id: 'mail', name: 'Почта' },
      { id: 'sms', name: 'СМС' },
    ],
    nodes,
  })

// 1 — вход по почте, 2 — выход по телефону, 3 — сайт среди своих каналов, 4 — без каналов.
const MAP = mapOf([
  node('1', { in: [{ text: 'Письмо', channel: 'mail' }, 'Звонок'] }),
  node('2', { out: [{ text: 'Звонок', channel: 'phone' }, { text: 'Без канала' }] }),
  node('3', { channels: ['site'] }),
  node('4'),
])

function at(id: string) {
  const found = MAP.nodes.find((item) => item.id === id)
  if (!found) throw new Error(`нет узла ${id}`)
  return found
}

describe('канал у узла', () => {
  it('вход — пункт «Входа» с каналом, выход — пункт «Выхода»', () => {
    expect(hasChoice(at('1'), { id: 'mail', dir: 'in' })).toBe(true)
    expect(hasChoice(at('1'), { id: 'mail', dir: 'out' })).toBe(false)
    expect(hasChoice(at('2'), { id: 'phone', dir: 'out' })).toBe(true)
    expect(hasChoice(at('2'), { id: 'phone', dir: 'in' })).toBe(false)
  })

  it('любое — вход, выход или свои каналы узла', () => {
    expect(hasChoice(at('1'), { id: 'mail', dir: 'any' })).toBe(true)
    expect(hasChoice(at('2'), { id: 'phone', dir: 'any' })).toBe(true)
    expect(hasChoice(at('3'), { id: 'site', dir: 'any' })).toBe(true)
    expect(hasChoice(at('3'), { id: 'site', dir: 'in' })).toBe(false)
    expect(hasChoice(at('4'), { id: 'site', dir: 'any' })).toBe(false)
  })
})

describe('каналы карты', () => {
  it('только каналы узлов — в порядке списка каналов карты', () => {
    expect(usedChannels(MAP).map(({ id }) => id)).toEqual(['site', 'phone', 'mail'])
  })

  it('фильтр — от двух каналов у узлов; у карты без каналов его нет', () => {
    expect(hasFilter(MAP)).toBe(true)
    expect(hasFilter(mapOf([node('1', { channels: ['site'] }), node('2')]))).toBe(false)
    expect(hasFilter({ ...MAP, channels: undefined })).toBe(false)
  })

  it('направление можно выбрать, только если на карте есть узел с ним', () => {
    expect(canChoose(MAP, { id: 'mail', dir: 'in' })).toBe(true)
    expect(canChoose(MAP, { id: 'mail', dir: 'out' })).toBe(false)
    expect(channelDirs(MAP, 'mail')).toEqual(['in', 'any'])
    expect(channelDirs(MAP, 'site')).toEqual(['any'])
    expect(channelCount(MAP, 'mail')).toBe(1)
    expect(channelCount(MAP, 'sms')).toBe(0)
  })
})

describe('выбор', () => {
  it('действует выбор с каналом узлов — один на канал, с каналом карты', () => {
    const live = liveChoices(MAP, [
      { id: 'mail', dir: 'in' },
      { id: 'mail', dir: 'out' },
      { id: 'sms', dir: 'any' },
      { id: 'site', dir: 'out' },
    ])
    expect(live).toEqual([
      { id: 'mail', dir: 'in', channel: { id: 'mail', name: 'Почта' } },
      { id: 'site', dir: 'out', channel: { id: 'site', name: 'Сайт' } },
    ])
  })

  it('на карте с одним каналом выбор не действует', () => {
    const single = mapOf([node('1', { channels: ['site'] })])
    expect(liveChoices(single, [{ id: 'site', dir: 'any' }])).toEqual([])
  })

  it('нажатое направление снимает выбор канала, другое заменяет его, новый канал — в конец', () => {
    const list = [
      { id: 'mail', dir: 'in' as const },
      { id: 'site', dir: 'any' as const },
    ]
    expect(toggleChoice(list, { id: 'mail', dir: 'in' })).toEqual([{ id: 'site', dir: 'any' }])
    expect(toggleChoice(list, { id: 'mail', dir: 'out' })).toEqual([
      { id: 'site', dir: 'any' },
      { id: 'mail', dir: 'out' },
    ])
    expect(toggleChoice(list, { id: 'phone', dir: 'any' })).toEqual([
      ...list,
      { id: 'phone', dir: 'any' },
    ])
  })

  it('нажатие на строку канала выбирает «любое», повторное — снимает канал с любым направлением', () => {
    expect(toggleChannel([], 'mail')).toEqual([{ id: 'mail', dir: 'any' }])
    expect(toggleChannel([{ id: 'mail', dir: 'in' }], 'mail')).toEqual([])
    expect(toggleChannel([{ id: 'mail', dir: 'in' }], 'site')).toEqual([
      { id: 'mail', dir: 'in' },
      { id: 'site', dir: 'any' },
    ])
  })
})

describe('карта под фильтром', () => {
  it('ярко — узлы с выбранным каналом в его направлении; хватает одного выбора', () => {
    const view = filterView(
      MAP,
      [
        { id: 'mail', dir: 'in' },
        { id: 'site', dir: 'any' },
      ],
      null,
    )
    expect(view.on).toBe(true)
    expect([...view.pass]).toEqual(['1', '3'])
    expect(view.lit).toEqual(
      new Map([
        ['1', new Set(['mail'])],
        ['3', new Set(['site'])],
      ]),
    )
    expect([view.shown, view.total]).toEqual([2, 4])
  })

  it('выбранный знак — ярко всегда, но в число подошедших не входит', () => {
    const view = filterView(MAP, [{ id: 'mail', dir: 'in' }], '4')
    expect([...view.pass]).toEqual(['1', '4'])
    expect(view.shown).toBe(1)
  })

  it('без выбора фильтр не действует', () => {
    const view = filterView(MAP, [], '1')
    expect(view.on).toBe(false)
    expect(view.shown).toBe(0)
  })

  it('линия ярко, если ярко хотя бы один её конец', () => {
    const view = filterView(MAP, [{ id: 'mail', dir: 'in' }], null)
    expect(lineLit(view, '1', '2')).toBe(true)
    expect(lineLit(view, '2', '1')).toBe(true)
    expect(lineLit(view, '2', '4')).toBe(false)
  })
})

describe('память выбора во вкладке', () => {
  it('у каждой карты свой выбор; пустой выбор забывается', () => {
    expect(readChoices('clinic/zapis')).toEqual([])
    writeChoices('clinic/zapis', liveChoices(MAP, [{ id: 'mail', dir: 'in' }]))
    expect(readChoices('clinic/zapis')).toEqual([{ id: 'mail', dir: 'in' }])
    expect(readChoices('clinic/other')).toEqual([])
    writeChoices('clinic/zapis', [])
    expect(readChoices('clinic/zapis')).toEqual([])
  })
})
