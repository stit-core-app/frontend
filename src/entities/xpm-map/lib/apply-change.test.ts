import type { XpmMap } from '../model/schema'
import { applyChange, elementRef, nextNodeId } from './apply-change'

const MAP: XpmMap = {
  xpm: 4,
  map: { name: 'Карта', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'a', name: 'Пациент', kind: 'актор' },
    { id: 'b', name: 'Клиника', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Запись' },
    { id: '11.1', type: 'point', lane: 'a', name: 'Оплата' },
    { id: 'Т1', type: 'trigger', lane: 'a', name: 'Есть время?' },
    { id: 'С2', type: 'event', lane: 'b', name: 'Звонок' },
  ],
}

const ADD = { action: 'add', target: { ref: 'xpm:point:m' } } as const

describe('правка на карте до ответа сервера', () => {
  it('добавление узла: номер — следующий за самым большим своего вида', () => {
    const added = applyChange(MAP, {
      ...ADD,
      value: { type: 'point', lane: 'b', name: 'Новая', at: 2 },
    })

    expect(added.nodes.at(-1)).toEqual({ id: '2', type: 'point', lane: 'b', name: 'Новая', at: 2 })
    expect(added.nodes).toHaveLength(5)
    expect(MAP.nodes).toHaveLength(4)
  })

  it('соединение: линия в конце списка линий', () => {
    const link = { from: '1', to: 'Т1', type: 'ток' } as const
    const linked = applyChange(MAP, {
      action: 'connect',
      target: { ref: 'xpm:map:m' },
      value: link,
    })

    expect(linked.links).toEqual([link])
    expect(
      applyChange(linked, { action: 'connect', target: { ref: 'xpm:map:m' }, value: link }).links,
    ).toEqual([link, link])
  })

  it('изменение поля узла и дорожки; перенос — дорожка и столбец', () => {
    const renamed = applyChange(MAP, {
      action: 'edit',
      target: { ref: 'xpm:point:m/1', field: 'name' },
      value: 'Приём',
    })
    const lane = applyChange(MAP, {
      action: 'edit',
      target: { ref: 'xpm:lane:m/b', field: 'name' },
      value: 'Регистратура',
    })
    const moved = applyChange(MAP, {
      action: 'move',
      target: { ref: 'xpm:event:m/С2' },
      value: { lane: 'a', at: 3 },
    })

    expect(renamed.nodes[0]?.name).toBe('Приём')
    expect(lane.lanes.map(({ name }) => name)).toEqual(['Пациент', 'Регистратура'])
    expect(moved.nodes.at(-1)).toMatchObject({ id: 'С2', lane: 'a', at: 3 })
  })

  it.each([
    ['узел без имени', { ...ADD, value: { type: 'point', lane: 'a' } }],
    [
      'линия без вида',
      { action: 'connect', target: { ref: 'xpm:map:m' }, value: { from: '1', to: '2' } },
    ],
    ['поле id', { action: 'edit', target: { ref: 'xpm:point:m/1', field: 'id' }, value: '9' }],
    [
      'поле вида',
      { action: 'edit', target: { ref: 'xpm:point:m/1', field: 'type' }, value: 'event' },
    ],
    ['поле не указано', { action: 'edit', target: { ref: 'xpm:point:m/1' }, value: 'А' }],
    ['пустое имя', { action: 'edit', target: { ref: 'xpm:point:m/1', field: 'name' }, value: '' }],
    [
      'перенос без столбца',
      { action: 'move', target: { ref: 'xpm:point:m/1' }, value: { lane: 'b' } },
    ],
    [
      'узел другого вида',
      { action: 'edit', target: { ref: 'xpm:event:m/1', field: 'name' }, value: 'А' },
    ],
    [
      'пустое имя дорожки',
      { action: 'edit', target: { ref: 'xpm:lane:m/a', field: 'name' }, value: '' },
    ],
  ] as const)('правка не по схеме — карта прежняя: %s', (_, draft) => {
    expect(applyChange(MAP, draft)).toEqual(MAP)
  })
})

describe('номер нового узла', () => {
  it.each([
    ['point', '2'],
    ['trigger', 'Т2'],
    ['event', 'С3'],
  ] as const)('%s — %s; номера с точкой не в счёт', (type, id) => {
    expect(nextNodeId(MAP.nodes, type)).toBe(id)
  })

  it('на пустой карте — первый', () => {
    expect(nextNodeId([], 'trigger')).toBe('Т1')
  })
})

it('адрес элемента карты — вид, карта и id; у нового узла id нет', () => {
  expect(elementRef('zapis-k-vrachu', 'point', '11.1')).toBe('xpm:point:zapis-k-vrachu/11.1')
  expect(elementRef('zapis-k-vrachu', 'event')).toBe('xpm:event:zapis-k-vrachu')
})
