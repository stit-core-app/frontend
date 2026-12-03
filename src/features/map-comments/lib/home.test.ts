import { elementAt, type MapElement, XpmMapSchema } from '@/entities/xpm-map'
import { commentHome } from './home'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: 'p', name: 'Выбор врача' },
    { id: 'Т1', type: 'trigger', lane: 'p', name: 'Есть время?' },
  ],
  links: [
    { from: '1', to: 'Т1', type: 'ток' },
    { from: 'С9', to: 'Т1', type: 'ток' },
    { from: 'С9', to: 'С8', type: 'ток' },
  ],
})

const at = (address: string): MapElement => {
  const element = elementAt(MAP, address)
  if (!element) throw new Error(`нет ${address}`)
  return element
}

describe('commentHome', () => {
  it('у знака и дорожки — свой адрес', () => {
    expect(commentHome('m', MAP, at('point-1'))).toEqual({ ref: 'xpm:point:m/1' })
    expect(commentHome('m', MAP, at('trigger-Т1'))).toEqual({ ref: 'xpm:trigger:m/Т1' })
    expect(commentHome('m', MAP, at('lane-p'))).toEqual({ ref: 'xpm:lane:m/p' })
  })

  it('у линии — знак, из которого она выходит, а без него — тот, в который приходит', () => {
    expect(commentHome('m', MAP, at('link-1>Т1'))).toEqual({
      ref: 'xpm:point:m/1',
      at: { sign: 'point', point: 'Выбор врача' },
    })
    expect(commentHome('m', MAP, at('link-С9>Т1'))).toEqual({
      ref: 'xpm:trigger:m/Т1',
      at: { sign: 'trigger', point: 'Есть время?' },
    })
    expect(commentHome('m', MAP, at('link-С9>С8'))).toBeNull()
  })
})
