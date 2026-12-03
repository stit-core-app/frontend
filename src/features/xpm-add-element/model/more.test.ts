import type { XpmNode } from '@/entities/xpm-map'
import { barrierDraft, corridorDraft, stageDraft, zoneDraft } from './more'

const BARE: XpmNode = { id: '2', type: 'point', lane: 'a', name: 'Запись' }
const POINT: XpmNode = { ...BARE, barriers: [{ text: 'Долго ждать' }] }

describe('правки «Добавить» кроме узлов', () => {
  it('барьер — поле barriers точки целиком: прежние барьеры на месте, новый — последним', () => {
    expect(barrierDraft('zapis', POINT, 'Нет окон')).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:zapis/2', field: 'barriers' },
      value: [{ text: 'Долго ждать' }, { text: 'Нет окон' }],
    })
    expect(barrierDraft('zapis', BARE, 'Нет окон').value).toEqual([{ text: 'Нет окон' }])
  })

  it('этап, серая зона и коридор — новые элементы без id: адрес вида без номера', () => {
    expect(stageDraft('zapis', 'Т1', 'Запись')).toEqual({
      action: 'add',
      target: { ref: 'xpm:stage:zapis' },
      value: { name: 'Запись', from: 'Т1' },
    })
    expect(zoneDraft('zapis', { from: '2', to: '5', lanes: ['a', 'b'] })).toEqual({
      action: 'add',
      target: { ref: 'xpm:zone:zapis' },
      value: { kind: 'серая зона', from: '2', to: '5', lanes: ['a', 'b'] },
    })
    expect(corridorDraft('zapis', 'С2', 'С3')).toEqual({
      action: 'add',
      target: { ref: 'xpm:corridor:zapis' },
      value: { from: 'С2', event: 'С3' },
    })
  })
})
