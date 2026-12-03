import type { XpmMap, XpmNode, XpmZone } from '@/entities/xpm-map'
import {
  choiceDraft,
  choiceOptions,
  connectDraft,
  cutDraft,
  editDraft,
  fieldsOf,
  isSwitchProperty,
  isTextProperty,
  moveDraft,
  removeDraft,
  spanDrafts,
  switchDraft,
} from './fields'

const node = (fields: Partial<XpmNode> & Pick<XpmNode, 'type'>): XpmNode => ({
  id: '1',
  lane: 'a',
  name: 'Узел',
  ...fields,
})

const POINT = ['lane', 'basis', 'edge', 'optional', 'control', 'wip', 'note']

describe('поля узла в панели', () => {
  it.each([
    ['точка — дорожка, выборы, признаки и уточнение', node({ type: 'point' }), POINT],
    [
      'опциональная — ещё «Когда бывает» после признака',
      node({ type: 'point', optional: true }),
      ['lane', 'basis', 'edge', 'optional', 'condition', 'control', 'wip', 'note'],
    ],
    [
      'вне контроля — ещё «Почему вне контроля» после признака',
      node({ type: 'point', control: 'вне контроля' }),
      ['lane', 'basis', 'edge', 'optional', 'control', 'control-reason', 'wip', 'note'],
    ],
    [
      'под контролем и не опциональная — без зависимых',
      node({ type: 'point', control: 'под контролем', optional: false }),
      POINT,
    ],
    ['триггер — дорожка и уточнение', node({ type: 'trigger' }), ['lane', 'note']],
    ['событие без назначения', node({ type: 'event' }), ['role', 'lane', 'note']],
    [
      'веха — ещё её точка',
      node({ type: 'event', role: 'веха' }),
      ['role', 'lane', 'attach', 'note'],
    ],
    [
      'внешний сигнал — источник и код',
      node({ type: 'event', role: 'внешний сигнал' }),
      ['role', 'lane', 'source', 'code', 'note'],
    ],
  ])('%s', (_, item, fields) => {
    expect(fieldsOf(item)).toEqual(fields)
  })

  it('текстовые свойства — только свободный текст, признаки — только флажки', () => {
    expect(
      (['source', 'code', 'condition', 'control-reason', 'note'] as const).every(isTextProperty),
    ).toBe(true)
    expect(
      (['lane', 'basis', 'optional', 'control', 'role', 'link-label'] as const).some(
        isTextProperty,
      ),
    ).toBe(false)
    expect((['optional', 'control', 'wip'] as const).every(isSwitchProperty)).toBe(true)
    expect(
      (['lane', 'basis', 'edge', 'role', 'attach', 'note', 'lane-external'] as const).some(
        isSwitchProperty,
      ),
    ).toBe(false)
  })
})

describe('пункты выбора', () => {
  const map: XpmMap = {
    xpm: 4,
    map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
    lanes: [
      { id: 'b', name: 'Врач', kind: 'агент' },
      { id: 'a', name: 'Пациент', kind: 'актор' },
    ],
    nodes: [
      node({ id: '1', type: 'point', name: 'Запись' }),
      node({ id: 'С1', type: 'event', name: 'Пришёл' }),
      node({ id: '2', type: 'point', name: 'Приём' }),
    ],
  }

  it('дорожка — дорожки карты по порядку, без «Не указано»', () => {
    expect(choiceOptions('lane', map, [], 'Не указано')).toEqual([
      { value: 'b', label: 'Врач' },
      { value: 'a', label: 'Пациент' },
    ])
  })

  it('значения нотации — с прописной, первым «Не указано» с пустым значением', () => {
    expect(choiceOptions('role', map, [], 'Не указано')).toEqual([
      { value: '', label: 'Не указано' },
      { value: 'старт', label: 'Старт' },
      { value: 'веха', label: 'Веха' },
      { value: 'управляющее', label: 'Управляющее' },
      { value: 'зарубка', label: 'Зарубка' },
      { value: 'внешний сигнал', label: 'Внешний сигнал' },
    ])
    expect(choiceOptions('basis', map, [], '—').map(({ label }) => label)).toEqual([
      '—',
      'Решение',
      'Изменение',
      'Контакт',
    ])
    expect(choiceOptions('edge', map, [], '—').map(({ value }) => value)).toEqual([
      '',
      'начало',
      'продолжение',
    ])
  })

  it('точка вехи — только точки, в порядке карты, именем и номером', () => {
    expect(choiceOptions('attach', map, ['2', 'С1', '1', 'нет'], 'Не указано')).toEqual([
      { value: '', label: 'Не указано' },
      { value: '2', label: 'Приём, 2' },
      { value: '1', label: 'Запись, 1' },
    ])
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

  it('снять линию — поле links карты без неё, остальные по порядку; без последней — null', () => {
    const one = { from: '1', to: '2', type: 'ток' } as const
    const two = { from: '2', to: 'С1', type: 'ток' } as const
    const three = { from: '1', to: '2', type: 'взаимодействие', direction: 'направленное' } as const
    expect(cutDraft('m', [one, two, three], one)).toEqual({
      action: 'edit',
      target: { ref: 'xpm:map:m', field: 'links' },
      value: [two, three],
    })
    expect(cutDraft('m', [two], two).value).toBeNull()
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

  it('признак: включённый пишет значение признака, выключенный снимает поле', () => {
    expect(switchDraft('m', 'point', '2', 'control', true)).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:m/2', field: 'control' },
      value: 'вне контроля',
    })
    expect(switchDraft('m', 'point', '2', 'optional', true).value).toBe(true)
    expect(switchDraft('m', 'point', '2', 'wip', true).value).toBe(true)
    expect(switchDraft('m', 'point', '2', 'wip', false)).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:m/2', field: 'wip' },
      value: null,
    })
  })

  it('выбор: дорожка — перенос только дорожкой, остальное — поле; «Не указано» снимает поле', () => {
    expect(choiceDraft('m', 'trigger', 'Т1', 'lane', 'b')).toEqual({
      action: 'move',
      target: { ref: 'xpm:trigger:m/Т1' },
      value: { lane: 'b' },
    })
    expect(choiceDraft('m', 'event', 'С1', 'attach', '2')).toEqual({
      action: 'edit',
      target: { ref: 'xpm:event:m/С1', field: 'attach' },
      value: '2',
    })
    expect(choiceDraft('m', 'point', '2', 'basis', '')).toEqual({
      action: 'edit',
      target: { ref: 'xpm:point:m/2', field: 'basis' },
      value: null,
    })
  })
})

describe('участок серой зоны', () => {
  const ZONE: XpmZone = { id: 'z1', kind: 'серая зона', from: '1', to: '3', lanes: ['a'] }

  it('правка — на каждое поле, которое стало другим; дорожки — своим списком', () => {
    const lanes = ['a', 'b']
    const drafts = spanDrafts('m', ZONE, { from: '1', to: '5', lanes })

    expect(drafts).toEqual([
      { action: 'edit', target: { ref: 'xpm:zone:m/z1', field: 'to' }, value: '5' },
      { action: 'edit', target: { ref: 'xpm:zone:m/z1', field: 'lanes' }, value: ['a', 'b'] },
    ])
    expect(drafts[1]?.value).not.toBe(lanes)
  })

  it('тот же участок — правок нет; у зоны без дорожек они — пустой список', () => {
    expect(spanDrafts('m', ZONE, { from: '1', to: '3', lanes: ['a'] })).toEqual([])
    expect(
      spanDrafts(
        'm',
        { id: 'z2', kind: 'серая зона', from: '2', to: '4' },
        {
          from: '1',
          to: '4',
          lanes: [],
        },
      ),
    ).toEqual([{ action: 'edit', target: { ref: 'xpm:zone:m/z2', field: 'from' }, value: '1' }])
  })
})
