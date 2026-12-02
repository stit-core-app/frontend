import { XpmMapSchema } from '../model/schema'
import { backgrounds, sliceLink } from './slice'

type Raw = Record<string, unknown>

const node = (id: string, type = 'point', extra: Raw = {}) => ({
  id,
  type,
  lane: 'a',
  name: `Узел ${id}`,
  ...extra,
})
const flow = (from: string, to: string, extra: Raw = {}) => ({ from, to, type: 'ток', ...extra })
const meet = (from: string, to: string, extra: Raw = {}) => ({
  from,
  to,
  type: 'взаимодействие',
  ...extra,
})

const mapOf = (nodes: Raw[], links: Raw[], corridors: Raw[] = []) =>
  XpmMapSchema.parse({
    xpm: 4,
    map: { name: 'Карта', modality: 'как есть', status: 'draft' },
    lanes: [{ id: 'a', name: 'Пациент', kind: 'актор' }],
    nodes,
    links,
    corridors,
  })

describe('связь знаков одного столбца', () => {
  it('взаимодействие без задержки — одновременно: синхронное — встреча, направленное — передача по его стрелке', () => {
    const map = mapOf(
      [node('1'), node('2'), node('3')],
      [meet('1', '2', { direction: 'синхронное' }), meet('3', '1')],
    )

    expect(sliceLink(map, '2', '1')).toEqual({ how: 'sync' })
    expect(sliceLink(map, '1', '3')).toEqual({ how: 'pass', from: '3', to: '1' })
  })

  it('взаимодействие с задержкой — уже не одновременно: знаки связаны по порядку', () => {
    const map = mapOf([node('1'), node('2')], [meet('1', '2', { delay: { time: 'до суток' } })])

    expect(sliceLink(map, '2', '1')).toEqual({ how: 'flow', from: '1', to: '2' })
  })

  it('веха наступает по итогу своей точки — с какой стороны ни выбрать', () => {
    const map = mapOf([node('1'), node('С1', 'event', { attach: '1' })], [])

    expect(sliceLink(map, 'С1', '1')).toEqual({ how: 'mark', of: '1' })
    expect(sliceLink(map, '1', 'С1')).toEqual({ how: 'mark', of: '1' })
  })

  it('общий предшественник: точка — ветки идут параллельно, триггер — это выбор одной из них', () => {
    const map = mapOf(
      [node('1'), node('Т1', 'trigger'), node('2'), node('3'), node('4'), node('5')],
      [
        flow('1', '2'),
        flow('1', '3'),
        flow('Т1', '4'),
        flow('Т1', '5'),
        flow('5', '4', { back: true }),
      ],
    )

    expect(sliceLink(map, '2', '3')).toEqual({ how: 'parallel', after: '1' })
    expect(sliceLink(map, '4', '5')).toEqual({ how: 'or', after: 'Т1' })
  })

  it('без общего предшественника — по линии между ними, а линии нет — порядок не задан', () => {
    const map = mapOf(
      [node('1'), node('2'), node('3'), node('6'), node('7'), node('8')],
      [flow('1', '2'), flow('8', '6', { back: true }), flow('8', '7')],
    )

    expect(sliceLink(map, '2', '1')).toEqual({ how: 'flow', from: '1', to: '2' })
    expect(sliceLink(map, '1', '3')).toEqual({ how: 'none' })
    // обратный ток — возврат, а не ветка: общего предшественника он не даёт
    expect(sliceLink(map, '6', '7')).toEqual({ how: 'none' })
  })
})

describe('фон коридора', () => {
  it('фоновые точки — куда ток идёт из события коридора; обратный ток и взаимодействие не в счёт', () => {
    const map = mapOf(
      [
        node('С1', 'event'),
        node('С2', 'event'),
        node('С3', 'event'),
        node('8'),
        node('9'),
        node('10'),
      ],
      [flow('С3', '8'), flow('С3', '9', { back: true }), meet('С3', '10')],
      [{ id: 'k1', from: 'С1', to: 'С2', event: 'С3' }],
    )

    expect(backgrounds(map)).toEqual([
      { id: 'k1', from: 'С1', to: 'С2', event: 'С3', points: ['8'], period: '' },
    ])
  })

  it('событие по расписанию — фон с периодом из кода; конца нет или он не на карте — фон без конца', () => {
    const map = mapOf(
      [
        node('С1', 'event'),
        node('С3', 'event', { source: ' Расписание ', code: 'каждый день в 9:00' }),
        node('8'),
      ],
      [flow('С3', '8')],
      [
        { id: 'k1', from: 'С1', event: 'С3' },
        { id: 'k2', from: 'С1', to: 'С9', event: 'С3' },
      ],
    )

    expect(backgrounds(map).map(({ to, period }) => [to, period])).toEqual([
      [null, 'каждый день в 9:00'],
      [null, 'каждый день в 9:00'],
    ])
  })
})
