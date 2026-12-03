import type { XpmNode } from '@/entities/xpm-map'
import {
  connectDraft,
  editDraft,
  isTextProperty,
  moveDraft,
  removeDraft,
  textFieldsOf,
} from './fields'

const node = (fields: Partial<XpmNode> & Pick<XpmNode, 'type'>): XpmNode => ({
  id: '1',
  lane: 'a',
  name: 'Узел',
  ...fields,
})

describe('текстовые поля узла в панели', () => {
  it.each([
    ['точка — только уточнение', node({ type: 'point' }), ['note']],
    [
      'опциональная — ещё «Когда бывает»',
      node({ type: 'point', optional: true }),
      ['condition', 'note'],
    ],
    [
      'вне контроля — ещё «Почему вне контроля»',
      node({ type: 'point', control: 'вне контроля' }),
      ['control-reason', 'note'],
    ],
    [
      'под контролем — без причины',
      node({ type: 'point', control: 'под контролем', optional: false }),
      ['note'],
    ],
    [
      'опциональная и вне контроля — по порядку панели',
      node({ type: 'point', optional: true, control: 'вне контроля' }),
      ['condition', 'control-reason', 'note'],
    ],
    ['триггер — уточнение', node({ type: 'trigger' }), ['note']],
    ['событие-веха — уточнение', node({ type: 'event', role: 'веха' }), ['note']],
    [
      'внешний сигнал — источник, код и уточнение',
      node({ type: 'event', role: 'внешний сигнал' }),
      ['source', 'code', 'note'],
    ],
  ])('%s', (_, item, fields) => {
    expect(textFieldsOf(item)).toEqual(fields)
  })

  it('текстовые свойства — только свободный текст, не выбор и не признак', () => {
    expect(
      (['source', 'code', 'condition', 'control-reason', 'note'] as const).every(isTextProperty),
    ).toBe(true)
    expect(
      (['lane', 'basis', 'optional', 'control', 'role', 'link-label'] as const).some(
        isTextProperty,
      ),
    ).toBe(false)
  })
})

describe('правки панели', () => {
  it('поле: адрес элемента и поле карты; пустое значение снимает поле', () => {
    expect(editDraft('m', 'point', '7', 'control_reason', 'нет доступа')).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:m/7', field: 'control_reason' },
      value: 'нет доступа',
    })
    expect(editDraft('m', 'lane', 'a', 'name', '')).toEqual({
      action: 'edit',
      target: { ref: 'xpm:lane:m/a', field: 'name' },
      value: null,
    })
  })

  it('удаление узла — по его адресу, без поля и значения', () => {
    expect(removeDraft('m', 'trigger', 'Т2')).toEqual({
      action: 'remove',
      target: { ref: 'xpm:trigger:m/Т2' },
      value: null,
    })
  })

  it('соединение — линия тока, правка карты целиком', () => {
    expect(connectDraft('m', '2', 'С1')).toEqual({
      action: 'connect',
      target: { ref: 'xpm:map:m' },
      value: { from: '2', to: 'С1', type: 'ток' },
    })
  })

  it('перенос — по адресу узла: дорожка и столбец', () => {
    expect(moveDraft('m', 'event', 'С1', { lane: 'b', at: 3 })).toEqual({
      action: 'move',
      target: { ref: 'xpm:event:m/С1' },
      value: { lane: 'b', at: 3 },
    })
  })
})
