import type { XpmMap } from '../model/schema'
import { applyChange, elementRef, nextNodeId, sameTarget } from './apply-change'

const MAP: XpmMap = {
  xpm: 4,
  map: { name: 'Карта', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'a', name: 'Пациент', kind: 'актор' },
    { id: 'b', name: 'Клиника', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'a', name: 'Запись' },
    { id: '11.1', type: 'point', lane: 'a', row: 'site', name: 'Оплата', at: 2, note: 'Касса' },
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

    expect(added.nodes.at(-1)).toEqual({ id: '12', type: 'point', lane: 'b', name: 'Новая', at: 2 })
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

  it('изменение поля узла и дорожки; null убирает поле', () => {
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
    const cleared = applyChange(MAP, {
      action: 'edit',
      target: { ref: 'xpm:point:m/11.1', field: 'note' },
      value: null,
    })

    expect(renamed.nodes[0]?.name).toBe('Приём')
    expect(lane.lanes.map(({ name }) => name)).toEqual(['Пациент', 'Регистратура'])
    expect(cleared.nodes[1]).not.toHaveProperty('note')
    expect(cleared.nodes[1]).toMatchObject({ id: '11.1', name: 'Оплата' })
  })

  it('удаление узла — вместе с его линиями; поле удаляют, как правку значением null', () => {
    const linked: XpmMap = {
      ...MAP,
      links: [
        { from: '1', to: 'Т1', type: 'ток' },
        { from: 'Т1', to: '11.1', type: 'ток' },
        { from: '11.1', to: 'С2', type: 'взаимодействие' },
      ],
    }
    const removed = applyChange(linked, {
      action: 'remove',
      target: { ref: 'xpm:trigger:m/Т1' },
      value: null,
    })
    const field = applyChange(MAP, {
      action: 'remove',
      target: { ref: 'xpm:point:m/11.1', field: 'note' },
      value: 'Касса',
    })

    expect(removed.nodes.map(({ id }) => id)).toEqual(['1', '11.1', 'С2'])
    expect(removed.links).toEqual([{ from: '11.1', to: 'С2', type: 'взаимодействие' }])
    expect(
      applyChange(MAP, { action: 'remove', target: { ref: 'xpm:point:m/Т1' }, value: null }),
    ).toBe(MAP)
    expect(
      applyChange(MAP, { action: 'remove', target: { ref: 'xpm:point:m/1' }, value: null }),
    ).not.toHaveProperty('links')
    expect(field.nodes[1]).not.toHaveProperty('note')
  })

  const move = (ref: string, value: unknown) =>
    applyChange(MAP, { action: 'move', target: { ref }, value }).nodes.find(({ id }) =>
      ref.endsWith(`/${id}`),
    )

  it('перенос: только изменённые поля места; на другой дорожке без нового ряда ряд снимается', () => {
    expect(move('xpm:event:m/С2', { lane: 'a', at: 3 })).toMatchObject({ lane: 'a', at: 3 })
    const lane = move('xpm:point:m/11.1', { lane: 'b' })
    expect(lane).toMatchObject({ lane: 'b', at: 2 })
    expect(lane).not.toHaveProperty('row')
  })

  it('перенос в своей дорожке ряд не снимает; новый ряд — с переносом; null убирает столбец', () => {
    expect(move('xpm:point:m/11.1', { lane: 'a', at: 4 })).toMatchObject({ row: 'site', at: 4 })
    expect(move('xpm:point:m/11.1', { lane: 'b', row: 'phone' })).toMatchObject({
      lane: 'b',
      row: 'phone',
    })
    const column = move('xpm:point:m/11.1', { at: null })
    expect(column).toMatchObject({ lane: 'a', row: 'site' })
    expect(column).not.toHaveProperty('at')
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
      'перенос с полем не места',
      { action: 'move', target: { ref: 'xpm:point:m/1' }, value: { lane: 'b', name: 'А' } },
    ],
    [
      'перенос с пустой дорожкой',
      { action: 'move', target: { ref: 'xpm:point:m/1' }, value: { lane: '' } },
    ],
    [
      'перенос с полем правки',
      { action: 'move', target: { ref: 'xpm:point:m/1', field: 'at' }, value: { at: 1 } },
    ],
    [
      'перенос узла другого вида',
      { action: 'move', target: { ref: 'xpm:event:m/1' }, value: { at: 1 } },
    ],
    [
      'узел другого вида',
      { action: 'edit', target: { ref: 'xpm:event:m/1', field: 'name' }, value: 'А' },
    ],
    ['отмена — до ответа сервера', { action: 'undo', target: { ref: 'xpm:map:m' }, value: 3 }],
    ['узел на дорожке, которой нет', { ...ADD, value: { type: 'point', lane: 'нет', name: 'А' } }],
    [
      'линия к узлу, которого нет',
      {
        action: 'connect',
        target: { ref: 'xpm:map:m' },
        value: { from: '1', to: 'нет', type: 'ток' },
      },
    ],
    [
      'линия от узла, которого нет',
      {
        action: 'connect',
        target: { ref: 'xpm:map:m' },
        value: { from: 'нет', to: '1', type: 'ток' },
      },
    ],
    [
      'перенос на дорожку, которой нет',
      { action: 'move', target: { ref: 'xpm:point:m/1' }, value: { lane: 'нет' } },
    ],
    [
      'пустое имя дорожки',
      { action: 'edit', target: { ref: 'xpm:lane:m/a', field: 'name' }, value: '' },
    ],
  ] as const)('правка не по схеме — карта прежняя: %s', (_, draft) => {
    expect(applyChange(MAP, draft)).toEqual(MAP)
  })
})

describe('линии карты целиком — так линию снимают', () => {
  const LINKS = [
    { from: '1', to: '11.1', type: 'ток' },
    { from: '11.1', to: 'Т1', type: 'ток' },
    { from: 'Т1', to: 'С2', type: 'ток' },
  ] as const
  const linked: XpmMap = { ...MAP, links: [...LINKS] }
  const cut = (value: unknown, field = 'links') =>
    ({ action: 'edit', target: { ref: 'xpm:map:m', field }, value }) as const

  it('список без снятой линии — остальные в прежнем порядке; null — поля links нет', () => {
    const rest = [LINKS[0], LINKS[2]]
    expect(applyChange(linked, cut(rest)).links).toEqual(rest)
    expect(applyChange(linked, cut(null))).not.toHaveProperty('links')
    expect(applyChange(linked, cut(null)).nodes).toBe(linked.nodes)
  })

  it('список не по схеме и другое поле карты карту не меняют', () => {
    expect(applyChange(linked, cut([{ from: '1' }]))).toBe(linked)
    expect(applyChange(linked, cut('Карта', 'name'))).toBe(linked)
    expect(applyChange(linked, cut(null, 'name'))).toBe(linked)
    expect(applyChange(linked, { ...cut(null), action: 'remove' })).toBe(linked)
  })

  it('повторить можно, пока линии карты те же', () => {
    const rest = [LINKS[1]]
    expect(sameTarget(linked, { ...linked, links: [...LINKS] }, cut(rest))).toBe(true)
    expect(sameTarget(linked, { ...linked, links: rest }, cut(rest))).toBe(false)
  })
})

describe('правку можно повторить на свежей карте', () => {
  const renamed = (map: XpmMap, id: string, name: string): XpmMap => ({
    ...map,
    nodes: map.nodes.map((node) => (node.id === id ? { ...node, name } : node)),
  })
  const EDIT = {
    action: 'edit',
    target: { ref: 'xpm:point:m/1', field: 'name' },
    value: 'А',
  } as const

  it('поле и место — пока элемент тот же; его изменили или убрали — нет', () => {
    const lane = {
      action: 'edit',
      target: { ref: 'xpm:lane:m/b', field: 'name' },
      value: 'А',
    } as const

    expect(sameTarget(MAP, renamed(MAP, '11.1', 'Касса'), EDIT)).toBe(true)
    expect(sameTarget(MAP, renamed(MAP, '1', 'Приём'), EDIT)).toBe(false)
    expect(sameTarget(MAP, { ...MAP, nodes: MAP.nodes.slice(1) }, EDIT)).toBe(false)
    expect(sameTarget(MAP, MAP, lane)).toBe(true)
    expect(sameTarget(MAP, { ...MAP, lanes: MAP.lanes.slice(0, 1) }, lane)).toBe(false)
  })

  it('новый узел — пока его дорожка есть; линия — пока есть оба её узла', () => {
    const add = { ...ADD, value: { type: 'point', lane: 'b', name: 'Новая' } } as const
    const link = {
      action: 'connect',
      target: { ref: 'xpm:map:m' },
      value: { from: '1', to: 'Т1', type: 'ток' },
    } as const

    expect(sameTarget(MAP, MAP, add)).toBe(true)
    expect(sameTarget(MAP, { ...MAP, lanes: MAP.lanes.slice(0, 1) }, add)).toBe(false)
    expect(sameTarget(MAP, MAP, link)).toBe(true)
    expect(sameTarget(MAP, { ...MAP, nodes: MAP.nodes.slice(1) }, link)).toBe(false)
    expect(
      sameTarget(MAP, { ...MAP, nodes: MAP.nodes.filter(({ id }) => id !== 'Т1') }, link),
    ).toBe(false)
  })
})

describe('участок серой зоны до ответа сервера', () => {
  const ZONED: XpmMap = {
    ...MAP,
    zones: [{ id: 'z1', kind: 'серая зона', from: '1', to: '11.1', lanes: ['a'] }],
  }
  const edit = (field: string, value: unknown) =>
    ({ action: 'edit', target: { ref: 'xpm:zone:m/z1', field }, value }) as const

  it('поле зоны меняется, как у сервера; остальные зоны и узлы — прежние', () => {
    expect(applyChange(ZONED, edit('to', 'Т1')).zones).toEqual([
      { id: 'z1', kind: 'серая зона', from: '1', to: 'Т1', lanes: ['a'] },
    ])
    expect(applyChange(ZONED, edit('lanes', ['a', 'b'])).zones?.[0]?.lanes).toEqual(['a', 'b'])
    expect(applyChange(ZONED, edit('to', 'Т1')).nodes).toBe(ZONED.nodes)
  })

  it('участок с узлом или дорожкой, которых нет, и карта без зон — без изменений', () => {
    expect(applyChange(ZONED, edit('from', '9')).zones).toEqual(ZONED.zones)
    expect(applyChange(ZONED, edit('to', '9')).zones).toEqual(ZONED.zones)
    expect(applyChange(ZONED, edit('lanes', ['a', 'нет'])).zones).toEqual(ZONED.zones)
    expect(applyChange(MAP, edit('to', 'Т1'))).toEqual(MAP)
  })

  it('повторить можно, пока зона та же', () => {
    const moved: XpmMap = {
      ...ZONED,
      zones: [{ id: 'z1', kind: 'серая зона', from: 'Т1', to: '11.1' }],
    }

    expect(sameTarget(ZONED, ZONED, edit('to', 'Т1'))).toBe(true)
    expect(sameTarget(ZONED, moved, edit('to', 'Т1'))).toBe(false)
    expect(sameTarget(ZONED, MAP, edit('to', 'Т1'))).toBe(false)
  })
})

describe('номер нового узла', () => {
  it.each([
    ['point', '12'],
    ['trigger', 'Т2'],
    ['event', 'С3'],
  ] as const)('%s — %s; у «11.1» номер 11', (type, id) => {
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
