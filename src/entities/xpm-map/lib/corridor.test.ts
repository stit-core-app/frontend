import { XpmMapSchema } from '../model/schema'
import { corridorAt } from './corridor'

const event = (id: string, name: string) => ({ id, type: 'event', lane: 'r', name })

// Запись создана — отменена — пациент пришёл: коридор от создания до прихода, внутри — отмена.
const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Карта', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'r', name: 'Регистратура', kind: 'агент' }],
  nodes: [
    event('С2', 'Запись создана'),
    event('С3', 'Запись отменена'),
    event('С4', 'Пациент пришёл'),
  ],
  corridors: [
    { id: 'k1', from: 'С2', to: 'С4', event: 'С3', note: 'в любой момент до визита' },
    { id: 'k2', from: 'С2', event: 'С9' },
  ],
})

describe('коридор по адресу', () => {
  it('находит коридор и его события по ссылкам', () => {
    const found = corridorAt(MAP, 'corridor-k1')
    expect(found?.corridor.note).toBe('в любой момент до визита')
    expect([found?.from?.name, found?.event?.name, found?.to?.name]).toEqual([
      'Запись создана',
      'Запись отменена',
      'Пациент пришёл',
    ])
  })

  it('открытый коридор — без конца; события нет на карте — его нет', () => {
    const found = corridorAt(MAP, 'corridor-k2')
    expect(found?.to).toBeUndefined()
    expect(found?.event).toBeUndefined()
    expect(found?.from?.id).toBe('С2')
  })

  it('чужой адрес и коридор, которого нет, — null', () => {
    expect(corridorAt(MAP, 'corridor-k9')).toBeNull()
    expect(corridorAt(MAP, 'zone-k1')).toBeNull()
    expect(corridorAt({ ...MAP, corridors: undefined }, 'corridor-k1')).toBeNull()
  })
})
