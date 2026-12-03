import { XpmMapSchema } from '../model/schema'
import { nextZone, zoneAt, zoneKind, zoneLanes, zoneSpan } from './zone'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Карта', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор' },
    { id: 'r', name: 'Регистратура', kind: 'агент' },
    { id: 'l', name: 'Лаборатория', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'p', name: 'Запись' },
    { id: 'Т1', type: 'trigger', lane: 'r', name: 'Есть слот?' },
    { id: '2', type: 'point', lane: 'r', name: 'Приём' },
  ],
  zones: [
    {
      id: 'z1',
      kind: 'серая зона',
      from: '1',
      to: '2',
      lanes: ['l', 'p', 'нет'],
      note: 'кто звонит',
    },
    { id: 'z2', kind: 'белое пятно', from: 'Т1', to: 'Т1' },
    { id: 'z3', kind: 'серая зона', from: '2', to: 'пропал' },
  ],
})

describe('зоны карты', () => {
  it('зона по адресу: вид, место по ходу карты и сколько зон; чужой вид и неизвестный id — зоны нет', () => {
    expect(zoneAt(MAP, 'zone-z2')).toMatchObject({
      zone: { id: 'z2' },
      kind: 'blank',
      position: 2,
      count: 3,
    })
    expect(zoneAt(MAP, 'zone-z1')).toMatchObject({ kind: 'zone', position: 1, count: 3 })
    expect(zoneAt(MAP, 'point-z1')).toBeNull()
    expect(zoneAt(MAP, 'zone-z9')).toBeNull()
    expect(zoneAt({ ...MAP, zones: undefined }, 'zone-z1')).toBeNull()
  })

  it('вид зоны: белое пятно — blank, серая зона — zone', () => {
    expect(zoneKind({ id: 'a', kind: 'белое пятно', from: '1', to: '1' })).toBe('blank')
    expect(zoneKind({ id: 'a', kind: 'серая зона', from: '1', to: '1' })).toBe('zone')
  })

  it('следующая зона по ходу карты, после последней — первая; одна зона — следующей нет', () => {
    expect(nextZone(MAP, 'z1')?.id).toBe('z2')
    expect(nextZone(MAP, 'z3')?.id).toBe('z1')
    expect(
      nextZone({ ...MAP, zones: [{ id: 'z1', kind: 'серая зона', from: '1', to: '2' }] }, 'z1'),
    ).toBeUndefined()
  })

  it('участок: от первого узла до последнего; один узел — зона у него; узла на карте нет — его id', () => {
    expect(zoneSpan(nthZone(0), MAP)).toMatchObject({
      kind: 'span',
      from: { name: 'Запись' },
      to: { name: 'Приём' },
    })
    expect(zoneSpan(nthZone(1), MAP)).toMatchObject({
      kind: 'point',
      point: { name: 'Есть слот?', type: 'trigger' },
    })
    expect(zoneSpan(nthZone(2), MAP)).toMatchObject({ kind: 'span', to: 'пропал' })
  })

  it('дорожки зоны — сверху вниз, как на карте; дорожки, которой нет, нет и в списке', () => {
    expect(zoneLanes(nthZone(0), MAP).map(({ name }) => name)).toEqual(['Пациент', 'Лаборатория'])
    expect(zoneLanes(nthZone(1), MAP)).toEqual([])
  })
})

function nthZone(index: number) {
  const zone = MAP.zones?.[index]
  if (!zone) throw new Error(`зоны ${index} нет`)
  return zone
}
