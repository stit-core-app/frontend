import { XpmMapSchema } from '../model/schema'
import { addressOf, refName } from './ref'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [{ id: '1', type: 'point', lane: 'p', name: 'Выбор врача' }],
})

describe('addressOf', () => {
  it('адрес панели элемента — «вид-id»; у карты целиком и подготовки панели нет', () => {
    expect(addressOf('xpm:point:m/7.1')).toBe('point-7.1')
    expect(addressOf('xpm:lane:m/p')).toBe('lane-p')
    expect(addressOf('xpm:event:m/С1')).toBe('event-С1')
    expect(addressOf('xpm:map:m')).toBeNull()
    expect(addressOf('xpm:prep:m')).toBeNull()
  })
})

describe('refName', () => {
  it('имя знака или дорожки; нет элемента — номер; карта целиком — имя карты', () => {
    expect(refName(MAP, 'xpm:point:m/1')).toBe('Выбор врача')
    expect(refName(MAP, 'xpm:lane:m/p')).toBe('Пациент')
    expect(refName(MAP, 'xpm:point:m/5.1')).toBe('5.1')
    expect(refName(MAP, 'xpm:lane:m/x')).toBe('x')
    expect(refName(MAP, 'xpm:map:m')).toBe('Запись к врачу')
  })
})
