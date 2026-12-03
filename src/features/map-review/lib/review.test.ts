import { XpmMapResponseSchema, XpmMapSchema } from '@/entities/xpm-map'
import { reviewCounts, reviewTotal, TONE, zoneLabel } from './review'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [
    { id: '1', type: 'point', lane: 'p', name: 'Выбор врача' },
    { id: '2', type: 'point', lane: 'p', name: 'Приём' },
    { id: 'Т1', type: 'trigger', lane: 'p', name: 'Есть время?' },
  ],
  zones: [
    { id: 'z1', kind: 'серая зона', from: '1', to: '2' },
    { id: 'z2', kind: 'белое пятно', from: 'Т1', to: 'Т1' },
  ],
})

const zone = (id: string) => {
  const found = MAP.zones?.find((item) => item.id === id)
  if (!found) throw new Error(`нет ${id}`)
  return found
}

describe('reviewCounts', () => {
  const data = (zones: boolean, pending: number) =>
    XpmMapResponseSchema.parse({
      data: {
        map: 'zapis-k-vrachu',
        name: 'Запись к врачу',
        status: 'draft',
        version: 3,
        content: zones ? MAP : { ...MAP, zones: undefined },
        pending: Array.from({ length: pending }, (_, index) => ({
          n: index + 1,
          action: 'rename',
          by: 'агент',
          at: '2026-12-03T05:00:00Z',
          state: 'допущение',
          refs: null,
        })),
        locked: null,
        folder: { access: 'editable', sync: 'ok' },
      },
    }).data

  it('правки без разбора, находки без ответа и зоны карты — и их сумма на островке', () => {
    const counts = reviewCounts(data(true, 2), 3)
    expect(counts).toEqual({ changes: 2, findings: 3, zones: 2 })
    expect(reviewTotal(counts)).toBe(7)
  })

  it('зон нет — ноль', () => {
    expect(reviewCounts(data(false, 0), 0)).toEqual({ changes: 0, findings: 0, zones: 0 })
  })
})

describe('zoneLabel', () => {
  it('вид и участок: от узла до узла', () => {
    expect(zoneLabel(MAP, zone('z1'))).toBe('Серая зона, от «Выбор врача» до «Приём»')
  })

  it('зона у одного узла — его видом', () => {
    expect(zoneLabel(MAP, zone('z2'))).toBe('Белое пятно, у триггера «Есть время?»')
  })

  it('узла нет на карте — его id, вид — точка', () => {
    expect(zoneLabel(MAP, { id: 'z3', kind: 'серая зона', from: '9', to: '9' })).toBe(
      'Серая зона, у точки «9»',
    )
    expect(zoneLabel(MAP, { id: 'z4', kind: 'серая зона', from: '1', to: '9' })).toBe(
      'Серая зона, от «Выбор врача» до «9»',
    )
  })
})

describe('TONE', () => {
  it('тяжесть канона — тон сообщения', () => {
    expect(TONE).toEqual({ ошибка: 'error', предупреждение: 'warning', подсказка: 'info' })
  })
})
