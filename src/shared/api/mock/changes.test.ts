import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const LOAD = '2026-11-29T10:00:00Z'
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const mapPath = (org: string, map: string) => `/api/projects/${idOf(org)}/maps/${map}`
const CLINIC = () => mapPath('clinic', 'zapis-k-vrachu')

const post = (path: string, body: Record<string, unknown>) =>
  fetch(`${path}/changes`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

const change = (body: Record<string, unknown>, path = CLINIC()) =>
  post(path, { expected_version: 7, seen_load: LOAD, request_id: crypto.randomUUID(), ...body })

const MapSchema = z.object({
  data: z.object({
    version: z.number(),
    content: z.object({
      nodes: z.array(z.looseObject({ id: z.string() })),
      links: z.array(z.looseObject({ from: z.string(), to: z.string() })).optional(),
    }),
  }),
})

async function content(path = CLINIC()) {
  const response = await fetch(path, { credentials: 'include' })
  return MapSchema.parse(await response.json()).data
}

const node = async (id: string) => (await content()).content.nodes.find((item) => item.id === id)
const json = async (response: Response): Promise<unknown> => response.json()
const RefsSchema = z.object({ data: z.object({ items: z.array(z.object({ ref: z.string() })) }) })
// Отказ — код ответа, код причины и она словами: её кабинет показывает у знака.
const ProblemSchema = z.object({ status: z.number(), code: z.string(), detail: z.string().min(1) })

describe('правка карты', () => {
  it('новый узел: адрес вида без id, номер выдаёт сервер — следующий своего вида; id первым полем', async () => {
    const response = await change({
      action: 'add',
      target: { ref: 'xpm:point:zapis-k-vrachu' },
      value: { type: 'point', lane: 'admin', name: 'Звонок', at: 3 },
    })

    expect(response.status).toBe(200)
    const after = { id: '18', type: 'point', lane: 'admin', name: 'Звонок', at: 3 }
    expect(await json(response)).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'добавление', after }],
      },
    })
    expect(Object.keys((await node('18')) ?? {})).toEqual(['id', 'type', 'lane', 'name', 'at'])
    expect(await node('18')).toEqual(after)
    expect((await content()).version).toBe(8)
  })

  it('номер — по старшему номеру своей буквы: у «12.1» номер 12, вид без type — из адреса', async () => {
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: {
        content: JSON.stringify({
          xpm: 4,
          map: { name: 'Запись', modality: 'как есть', status: 'draft' },
          lanes: [{ id: 'patient', name: 'Пациент', kind: 'актор' }],
          nodes: [
            { id: '3', type: 'point', lane: 'patient', name: 'А' },
            { id: '12.1', type: 'point', lane: 'patient', name: 'Б' },
            { id: 'Т2', type: 'trigger', lane: 'patient', name: 'В?' },
            { id: 'Т2x', type: 'trigger', lane: 'patient', name: 'Г?' },
          ],
        }),
      },
    })
    const add = async (type: string, version: number) => {
      const response = await change({
        action: 'add',
        target: { ref: `xpm:${type}:zapis-k-vrachu` },
        value: { lane: 'patient', name: 'Новый' },
        expected_version: version,
      })
      return RefsSchema.parse(await response.json()).data.items[0]?.ref
    }

    expect(await add('point', 7)).toBe('xpm:point:zapis-k-vrachu/13')
    expect(await add('trigger', 8)).toBe('xpm:trigger:zapis-k-vrachu/Т3')
    expect(await add('event', 9)).toBe('xpm:event:zapis-k-vrachu/С1')
    expect(await node('Т3')).toEqual({ id: 'Т3', type: 'trigger', lane: 'patient', name: 'Новый' })
  })

  it('поле: прежнее и новое значение; поля не было — добавление; null убирает поле', async () => {
    const name = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })
    expect(await json(name)).toMatchObject({
      data: {
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/1',
            field: 'name',
            op: 'изменение',
            before: 'Хочу к врачу!',
            after: 'Надо к врачу',
          },
        ],
      },
    })

    const note = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'note' },
      value: 'Заметка',
      expected_version: 8,
    })
    expect(await json(note)).toMatchObject({
      data: { items: [{ field: 'note', op: 'добавление', after: 'Заметка' }] },
    })

    const row = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/2', field: 'row' },
      value: null,
      expected_version: 9,
    })
    expect(await json(row)).toMatchObject({
      data: { items: [{ field: 'row', op: 'удаление', before: 'site' }] },
    })
    expect(await node('1')).toMatchObject({ name: 'Надо к врачу', note: 'Заметка' })
    expect(await node('2')).not.toHaveProperty('row')
  })

  it('удаление поля — как правка значением null; удалить можно только узел, не дорожку', async () => {
    const note = await change({
      action: 'remove',
      target: { ref: 'xpm:point:zapis-k-vrachu/2', field: 'note' },
      value: null,
    })
    expect(await json(note)).toMatchObject({
      data: {
        items: [
          { field: 'note', op: 'удаление', before: 'Расписание открыто на две недели вперёд' },
        ],
      },
    })
    expect(await node('2')).not.toHaveProperty('note')

    const lane = await change({
      action: 'remove',
      target: { ref: 'xpm:lane:zapis-k-vrachu/admin' },
      value: null,
      expected_version: 8,
    })
    expect(lane.status).toBe(422)
  })

  it('поле дорожки правится по её адресу', async () => {
    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:lane:zapis-k-vrachu/admin', field: 'name' },
      value: 'Регистратура',
    })

    expect(await json(response)).toMatchObject({
      data: { items: [{ ref: 'xpm:lane:zapis-k-vrachu/admin', op: 'изменение' }] },
    })
  })

  it('соединение: поле links карты целиком — до и после весь список', async () => {
    const before = (await content()).content.links
    const link = { from: '1', to: '2', type: 'ток' }
    const response = await change({
      action: 'connect',
      target: { ref: 'xpm:map:zapis-k-vrachu', field: 'links' },
      value: link,
    })

    expect(await json(response)).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [
          {
            ref: 'xpm:map:zapis-k-vrachu',
            field: 'links',
            op: 'изменение',
            before,
            after: [...(before ?? []), link],
          },
        ],
      },
    })
    expect((await content()).content.links).toEqual([...(before ?? []), link])
  })

  it('снять линию — правка поля links карты: список без неё; без последней линии поля нет', async () => {
    const ref = 'xpm:map:zapis-k-vrachu'
    const before = (await content()).content.links ?? []
    const after = before.slice(1)
    const response = await change({ action: 'edit', target: { ref, field: 'links' }, value: after })

    expect(await json(response)).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [{ ref, field: 'links', op: 'изменение', before, after }],
      },
    })
    expect((await content()).content.links).toEqual(after)

    const last = await change({
      expected_version: 8,
      action: 'edit',
      target: { ref, field: 'links' },
      value: null,
    })
    expect(RefsSchema.parse(await json(last)).data.items).toEqual([{ ref }])
    expect((await content()).content.links).toBeUndefined()
  })

  it('другое поле карты целиком так не правят', async () => {
    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:map:zapis-k-vrachu', field: 'name' },
      value: 'Запись',
    })
    expect(ProblemSchema.parse(await json(response))).toMatchObject({
      status: 422,
      code: 'EXCHANGE_CHANGE_INVALID',
    })
  })

  it('новый канал: id латиницей из имени, занятый — с номером через «_»; без имени — отказ', async () => {
    const add = (name: unknown, ref = 'xpm:channel:zapis-k-vrachu') =>
      change({ action: 'add', target: { ref }, value: { name } })
    const first = await add('Телеграм: чат клиники')
    expect(first.status).toBe(200)
    expect(RefsSchema.parse(await json(first)).data.items.map(({ ref }) => ref)).toEqual([
      'xpm:channel:zapis-k-vrachu/telegram_chat_kliniki',
    ])
    const second = await change({
      action: 'add',
      target: { ref: 'xpm:channel:zapis-k-vrachu' },
      value: { name: 'Телеграм: чат клиники' },
      expected_version: 8,
    })
    expect(RefsSchema.parse(await json(second)).data.items.map(({ ref }) => ref)).toEqual([
      'xpm:channel:zapis-k-vrachu/telegram_chat_kliniki_2',
    ])
    const long = await change({
      action: 'add',
      target: { ref: 'xpm:channel:zapis-k-vrachu' },
      value: { name: 'Очень длинное имя канала записи' },
      expected_version: 9,
    })
    expect(RefsSchema.parse(await json(long)).data.items.map(({ ref }) => ref)).toEqual([
      'xpm:channel:zapis-k-vrachu/ochen_dlinnoe_imya',
    ])
    const channels = z
      .object({ data: z.object({ content: z.object({ channels: z.array(z.unknown()) }) }) })
      .parse(await (await fetch(CLINIC(), { credentials: 'include' })).json()).data.content.channels
    expect(channels.slice(-3)).toEqual([
      { id: 'telegram_chat_kliniki', name: 'Телеграм: чат клиники' },
      { id: 'telegram_chat_kliniki_2', name: 'Телеграм: чат клиники' },
      { id: 'ochen_dlinnoe_imya', name: 'Очень длинное имя канала записи' },
    ])

    for (const response of [
      await add(''),
      await add(7),
      await add('Сайт', 'xpm:channel:zapis-k-vrachu/site'),
    ]) {
      expect(ProblemSchema.parse(await json(response)).status).toBeGreaterThanOrEqual(409)
    }
  })

  it('первая линия карты — добавление поля links; обратная линия тока — возврат, её можно', async () => {
    const path = mapPath('clinic', 'dozvon-v-kliniku')
    const send = (body: Record<string, unknown>, version: number) =>
      change({ ...body, expected_version: version }, path)
    const add = (name: string, version: number) =>
      send(
        {
          action: 'add',
          target: { ref: 'xpm:point:dozvon-v-kliniku' },
          value: { type: 'point', lane: 'uchastnik', name },
        },
        version,
      )
    await add('Звонок', 1)
    await add('Ответ', 2)
    const connect = (from: string, to: string, version: number) =>
      send(
        {
          action: 'connect',
          target: { ref: 'xpm:map:dozvon-v-kliniku' },
          value: { from, to, type: 'ток' },
        },
        version,
      )

    const first = await connect('1', '2', 3)
    expect(await json(first)).toMatchObject({
      data: {
        items: [{ field: 'links', op: 'добавление', after: [{ from: '1', to: '2', type: 'ток' }] }],
      },
    })
    expect((await connect('2', '1', 4)).status).toBe(200)
    expect((await content(path)).content.links).toHaveLength(2)
  })

  it('перенос: только изменённые поля места; на другой дорожке без нового ряда ряд снимается', async () => {
    const response = await change({
      action: 'move',
      target: { ref: 'xpm:point:zapis-k-vrachu/2' },
      value: { lane: 'admin', at: 5 },
    })

    expect(await json(response)).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [
          {
            ref: 'xpm:point:zapis-k-vrachu/2',
            field: 'lane',
            op: 'изменение',
            before: 'patient',
            after: 'admin',
          },
          { ref: 'xpm:point:zapis-k-vrachu/2', field: 'row', op: 'удаление', before: 'site' },
          { ref: 'xpm:point:zapis-k-vrachu/2', field: 'at', op: 'добавление', after: 5 },
        ],
      },
    })
    const moved = await node('2')
    expect(moved).toMatchObject({ lane: 'admin', at: 5 })
    expect(moved).not.toHaveProperty('row')

    const again = await change({
      action: 'move',
      target: { ref: 'xpm:point:zapis-k-vrachu/2' },
      value: { lane: 'admin', at: 5 },
      expected_version: 8,
    })
    expect(again.status).toBe(422)
    expect(await json(again)).toMatchObject({ code: 'EXCHANGE_NOTHING_CHANGED' })
  })

  it('перенос в своей дорожке ряд не снимает; новый ряд — с переносом; null убирает столбец', async () => {
    const same = await change({
      action: 'move',
      target: { ref: 'xpm:point:zapis-k-vrachu/2' },
      value: { lane: 'patient', at: 4 },
    })
    expect(await json(same)).toMatchObject({
      data: { items: [{ field: 'at', op: 'добавление', after: 4 }] },
    })

    const row = await change({
      action: 'move',
      target: { ref: 'xpm:point:zapis-k-vrachu/2' },
      value: { row: 'phone', at: null },
      expected_version: 8,
    })
    expect(await json(row)).toMatchObject({
      data: {
        items: [
          { field: 'row', op: 'изменение', before: 'site', after: 'phone' },
          { field: 'at', op: 'удаление', before: 4 },
        ],
      },
    })
    expect(await node('2')).toMatchObject({ lane: 'patient', row: 'phone' })
    expect(await node('2')).not.toHaveProperty('at')
  })

  it('повтор с тем же ключом запроса — прежний ответ, карта меняется один раз', async () => {
    const body = {
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Повтор',
      request_id: '6f1c2a3e-8b4d-4e5f-9a6b-7c8d9e0f1a2b',
    }

    const first = await json(await change(body))
    const second = await json(await change(body))

    expect(second).toEqual(first)
    expect((await content()).version).toBe(8)
  })

  it.each([
    [
      'версия вида больше журнальной: такой карты не было',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        expected_version: 8,
      },
      409,
      'EXCHANGE_VERSION_AHEAD',
    ],
    [
      'карту перезагрузили из файлов после того, как её открыли',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        seen_load: '2026-11-28T10:00:00Z',
      },
      409,
      'EXCHANGE_MAP_VIEW_STALE',
    ],
    [
      'вид без отметки загрузки у загруженной карты',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        seen_load: null,
      },
      409,
      'EXCHANGE_MAP_VIEW_STALE',
    ],
    [
      'новый узел на дорожке, которой нет',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'нет', name: 'А' },
      },
      422,
      'EXCHANGE_REFERENCE_BROKEN',
    ],
    [
      'id в адресе нового узла уже есть',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu/1' },
        value: { type: 'point', lane: 'admin', name: 'А' },
      },
      409,
      'EXCHANGE_ID_TAKEN',
    ],
    [
      'id нового узла занят узлом другого вида',
      {
        action: 'add',
        target: { ref: 'xpm:event:zapis-k-vrachu/1' },
        value: { type: 'event', lane: 'admin', name: 'А' },
      },
      409,
      'EXCHANGE_ID_TAKEN',
    ],
    [
      'вид в адресе — не вид значения',
      {
        action: 'add',
        target: { ref: 'xpm:event:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin', name: 'А' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'id в значении нового узла',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { id: '50', type: 'point', lane: 'admin', name: 'А' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'новый узел с полем правки',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu', field: 'name' },
        value: { type: 'point', lane: 'admin', name: 'А' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'новый узел без имени — карта после правки не по схеме',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin' },
      },
      422,
      'EXCHANGE_INVALID_RESULT',
    ],
    [
      'узла этого вида нет',
      { action: 'edit', target: { ref: 'xpm:event:zapis-k-vrachu/1', field: 'name' }, value: 'А' },
      404,
      'EXCHANGE_ELEMENT_NOT_FOUND',
    ],
    [
      'дорожки нет',
      { action: 'edit', target: { ref: 'xpm:lane:zapis-k-vrachu/net', field: 'name' }, value: 'А' },
      404,
      'EXCHANGE_ELEMENT_NOT_FOUND',
    ],
    [
      'значение то же',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'Хочу к врачу!',
      },
      422,
      'EXCHANGE_NOTHING_CHANGED',
    ],
    [
      'поле убирают, а его и так нет',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'note' },
        value: null,
      },
      422,
      'EXCHANGE_NOTHING_CHANGED',
    ],
    [
      'пустое имя — карта после правки не по схеме',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: '',
      },
      422,
      'EXCHANGE_INVALID_RESULT',
    ],
    [
      'линия, которая уже есть',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: 'С1', to: '1', type: 'ток' },
      },
      422,
      'EXCHANGE_LINK_EXISTS',
    ],
    [
      'обратная линия взаимодействия к линии тока',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: '1', to: 'С1', type: 'взаимодействие' },
      },
      422,
      'EXCHANGE_LINK_EXISTS',
    ],
    [
      'конец линии, которого нет',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: '1', to: 'нет', type: 'ток' },
      },
      422,
      'EXCHANGE_REFERENCE_BROKEN',
    ],
    [
      'начало линии, которого нет',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: 'нет', to: '1', type: 'ток' },
      },
      422,
      'EXCHANGE_REFERENCE_BROKEN',
    ],
    [
      'линия не того вида — карта после правки не по схеме',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: '1', to: '2', type: 'связь' },
      },
      422,
      'EXCHANGE_INVALID_RESULT',
    ],
    [
      'линия из узла в него же',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: '1', to: '1', type: 'ток' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'соединение в другом поле карты',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu', field: 'lanes' },
        value: { from: '1', to: '2', type: 'ток' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'соединение по адресу узла',
      {
        action: 'connect',
        target: { ref: 'xpm:point:zapis-k-vrachu/1' },
        value: { from: '1', to: '2', type: 'ток' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'перенос на дорожку, которой нет',
      {
        action: 'move',
        target: { ref: 'xpm:point:zapis-k-vrachu/1' },
        value: { lane: 'нет', at: 0 },
      },
      422,
      'EXCHANGE_REFERENCE_BROKEN',
    ],
    [
      'перенос в столбец не той формы — карта после правки не по схеме',
      { action: 'move', target: { ref: 'xpm:point:zapis-k-vrachu/1' }, value: { at: -1 } },
      422,
      'EXCHANGE_INVALID_RESULT',
    ],
    [
      'перенос с полем не места',
      {
        action: 'move',
        target: { ref: 'xpm:point:zapis-k-vrachu/1' },
        value: { lane: 'admin', name: 'А' },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'перенос с полем правки',
      {
        action: 'move',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'at' },
        value: { at: 1 },
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'перенос узла, которого нет',
      { action: 'move', target: { ref: 'xpm:point:zapis-k-vrachu/99' }, value: { at: 1 } },
      404,
      'EXCHANGE_ELEMENT_NOT_FOUND',
    ],
    [
      'поле id не правят',
      { action: 'edit', target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'id' }, value: '99' },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'поле вида не правят',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'type' },
        value: 'event',
      },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'поле не указано',
      { action: 'edit', target: { ref: 'xpm:point:zapis-k-vrachu/1' }, value: 'А' },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'правка поля по адресу карты целиком',
      { action: 'edit', target: { ref: 'xpm:map:zapis-k-vrachu', field: 'name' }, value: 'А' },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'адрес другой карты',
      { action: 'edit', target: { ref: 'xpm:point:drugaya/1', field: 'name' }, value: 'А' },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    ['тело не по схеме — проверка запроса', { action: 'rename' }, 422, 'VALIDATION_FAILED'],
    [
      'ключ запроса — не UUID',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        request_id: 'ключ',
      },
      422,
      'VALIDATION_FAILED',
    ],
    [
      'UUID ключа не в каноническом виде',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        request_id: '6F1C2A3E-8B4D-4E5F-9A6B-7C8D9E0F1A2B',
      },
      422,
      'EXCHANGE_INVALID_REQUEST_ID',
    ],
    [
      'отмена с полем',
      { action: 'undo', target: { ref: 'xpm:map:zapis-k-vrachu', field: 'links' }, value: 7 },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'отмена по адресу узла',
      { action: 'undo', target: { ref: 'xpm:point:zapis-k-vrachu/1' }, value: 7 },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
    [
      'отмена без своих правок',
      { action: 'undo', target: { ref: 'xpm:map:zapis-k-vrachu' }, value: 7 },
      409,
      'EXCHANGE_UNDO_UNAVAILABLE',
    ],
  ])('%s — %i %s с причиной словами, карта прежняя', async (_, body, status, code) => {
    const response = await change(body)

    expect(response.status).toBe(status)
    expect(ProblemSchema.parse(await response.json())).toMatchObject({ status, code })
    expect((await content()).version).toBe(7)
  })

  it('неверная правка с устаревшей версией — отказ правки: версию сервер сверяет после разбора', async () => {
    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'id' },
      value: '99',
      expected_version: 6,
    })

    expect(await json(response)).toMatchObject({ code: 'EXCHANGE_CHANGE_INVALID' })
  })

  it('карта только для чтения по описи — отказ; устойчивую не правят; карты или проекта нет — 404', async () => {
    const edit = (ref: string) => ({
      action: 'edit',
      target: { ref, field: 'name' },
      value: 'А',
      expected_version: 1,
    })
    const refusal = async (ref: string, path: string) => json(await change(edit(ref), path))
    // Только чтение даёт лишь опись встроенного проекта; у «stit-core» и «Сети клиник» её карты правимые.
    db.map.update({ where: { map: { equals: 'kak-rabotat' } }, data: { readOnly: true } })

    expect(
      await refusal('xpm:point:kak-rabotat/1', mapPath('stit-core', 'kak-rabotat')),
    ).toMatchObject({ status: 409, code: 'EXCHANGE_MAP_READ_ONLY' })
    expect(
      await refusal(
        'xpm:lane:zabor-biomateriala/uchastnik',
        mapPath('clinic', 'zabor-biomateriala'),
      ),
    ).toMatchObject({ status: 409, code: 'EXCHANGE_MAP_STABLE' })
    expect(await refusal('xpm:point:net/1', mapPath('clinic', 'net'))).toMatchObject({
      status: 404,
      code: 'EXCHANGE_MAP_NOT_FOUND',
    })
    expect(await refusal('xpm:point:net/1', '/api/projects/net/maps/net')).toMatchObject({
      status: 404,
      code: 'EXCHANGE_PROJECT_NOT_FOUND',
    })
  })

  it('без входа — 401', async () => {
    db.session.deleteMany({ where: {} })

    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'А',
    })

    expect(response.status).toBe(401)
  })

  describe('отмена своей правки', () => {
    const undo = (n: unknown, version: number) =>
      change({
        action: 'undo',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: n,
        expected_version: version,
      })

    it('отмена — обратные элементы своей последней правки; это тоже правка: отмена отмены возвращает', async () => {
      await change({
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'Надо к врачу',
      })

      const back = await undo(8, 8)

      expect(await json(back)).toEqual({
        data: {
          n: 9,
          version: 9,
          state: null,
          items: [
            {
              ref: 'xpm:point:zapis-k-vrachu/1',
              field: 'name',
              op: 'изменение',
              before: 'Надо к врачу',
              after: 'Хочу к врачу!',
            },
          ],
        },
      })
      expect(await node('1')).toMatchObject({ name: 'Хочу к врачу!' })
      expect((await undo(8, 9)).status).toBe(409)
      expect(await json(await undo(9, 9))).toMatchObject({ data: { n: 10 } })
      expect(await node('1')).toMatchObject({ name: 'Надо к врачу' })
    })

    it('отмена нового узла убирает его, отмена переноса возвращает место', async () => {
      await change({
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin', name: 'Звонок' },
      })
      expect(await json(await undo(8, 8))).toMatchObject({
        data: { items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'удаление' }] },
      })
      expect(await node('18')).toBeUndefined()

      await change({
        action: 'move',
        target: { ref: 'xpm:point:zapis-k-vrachu/2' },
        value: { lane: 'admin', at: 5 },
        expected_version: 9,
      })
      const FieldsSchema = z.object({
        data: z.object({ items: z.array(z.object({ field: z.string() })) }),
      })
      const moved = FieldsSchema.parse(await (await undo(10, 10)).json())
      // Обратные элементы — в обратном порядке.
      expect(moved.data.items.map(({ field }) => field)).toEqual(['at', 'row', 'lane'])
      const back = await node('2')
      expect(back).toMatchObject({ lane: 'patient', row: 'site' })
      expect(back).not.toHaveProperty('at')
    })

    it('удаление узла — сначала поле links карты без его линий, потом узел; отмена возвращает и то и другое', async () => {
      const { links = [], nodes } = (await content()).content
      const gone = nodes.find(({ id }) => id === 'Т2')
      const kept = links.filter(({ from, to }) => from !== 'Т2' && to !== 'Т2')

      const removed = await change({
        action: 'remove',
        target: { ref: 'xpm:trigger:zapis-k-vrachu/Т2' },
        value: null,
      })

      expect(await json(removed)).toEqual({
        data: {
          n: 8,
          version: 8,
          state: null,
          items: [
            {
              ref: 'xpm:map:zapis-k-vrachu',
              field: 'links',
              op: 'изменение',
              before: links,
              after: kept,
            },
            { ref: 'xpm:trigger:zapis-k-vrachu/Т2', op: 'удаление', before: gone },
          ],
        },
      })
      expect(kept).toHaveLength(links.length - 3)
      expect(await node('Т2')).toBeUndefined()

      expect((await undo(8, 8)).status).toBe(200)
      const back = (await content()).content
      expect(back.nodes.find(({ id }) => id === 'Т2')).toEqual(gone)
      expect(back.links).toEqual(links)
    })

    it('узел без линий уходит одним элементом правки', async () => {
      await change({
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin', name: 'Звонок' },
      })

      const removed = await change({
        action: 'remove',
        target: { ref: 'xpm:point:zapis-k-vrachu/18' },
        value: null,
        expected_version: 8,
      })

      expect(await json(removed)).toMatchObject({
        data: { items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'удаление' }] },
      })
      expect(await node('18')).toBeUndefined()
    })

    it.each([
      ['номер не своей последней правки', 7, 409, 'EXCHANGE_UNDO_UNAVAILABLE'],
      ['номер — не число', 'восемь', 422, 'EXCHANGE_CHANGE_INVALID'],
    ])('%s — %i %s', async (_, n, status, code) => {
      await change({
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'Надо к врачу',
      })

      const response = await undo(n, 8)

      expect(response.status).toBe(status)
      expect(await json(response)).toMatchObject({ code })
    })

    it('отменяемое изменили после — 409 ELEMENT_CHANGED, карта прежняя', async () => {
      await change({
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'Надо к врачу',
      })
      db.map.update({
        where: { map: { equals: 'zapis-k-vrachu' } },
        data: {
          content: (
            db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })?.content ?? ''
          ).replace('Надо к врачу', 'Агент переименовал'),
        },
      })

      const response = await undo(8, 8)

      expect(await json(response)).toMatchObject({ status: 409, code: 'EXCHANGE_ELEMENT_CHANGED' })
      expect(await node('1')).toMatchObject({ name: 'Агент переименовал' })
    })
  })
})

describe('правка с устаревшего вида', () => {
  const author = () => db.user.getAll()[0]?.name
  const rename = (id: string, value: string, seen: number) =>
    change({
      action: 'edit',
      target: { ref: `xpm:point:zapis-k-vrachu/${id}`, field: 'name' },
      value,
      expected_version: seen,
    })
  const ViewSchema = z.object({
    data: z.object({
      version: z.number(),
      pending: z.array(z.looseObject({ n: z.number() })),
      locked: z.array(z.string()),
    }),
  })
  const view = async () => {
    const response = await fetch(CLINIC(), { credentials: 'include' })
    return ViewSchema.parse(await response.json()).data
  }

  it('без пересечения правка ложится на карту сейчас; другое поле того же узла — не пересечение', async () => {
    await rename('1', 'А', 7)
    await rename('2', 'Б', 7)

    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/2', field: 'note' },
      value: 'Заметка',
      expected_version: 7,
    })

    expect(await json(response)).toMatchObject({ data: { n: 10, version: 10, state: null } })
    expect(await node('1')).toMatchObject({ name: 'А' })
    expect(await node('2')).toMatchObject({ name: 'Б', note: 'Заметка' })
  })

  it('то же место — столкновение: что видел автор и что хотел, место сейчас и действующая правка; карта прежняя', async () => {
    await rename('1', 'А', 7)
    await rename('1', 'В', 8)

    const response = await rename('1', 'Б', 7)

    // Время записи — любое: правки пишутся по часам мока.
    const at: unknown = expect.any(String)
    const item = {
      ref: 'xpm:point:zapis-k-vrachu/1',
      field: 'name',
      op: 'изменение',
      before: 'Хочу к врачу!',
      after: 'Б',
      current: 'В',
      change: { n: 9, by: author(), at },
    }
    expect(await json(response)).toEqual({
      data: { n: 10, version: 10, state: 'столкновение', items: [item] },
    })
    expect(await node('1')).toMatchObject({ name: 'В' })
    const map = await view()
    expect(map.version).toBe(10)
    expect(map.pending.at(-1)).toEqual({
      n: 10,
      action: 'edit',
      by: author(),
      at,
      state: 'столкновение',
      refs: ['xpm:point:zapis-k-vrachu/1'],
      items: [item],
    })
    expect(map.locked).toContain('xpm:point:zapis-k-vrachu/1')
    const list = await fetch(`/api/projects/${idOf('clinic')}/maps`, { credentials: 'include' })
    const counted: unknown = expect.arrayContaining([
      expect.objectContaining({ map: 'zapis-k-vrachu', pending_count: 3 }),
    ])
    expect(await json(list)).toMatchObject({ data: counted })
  })

  it('место столкновения и правки агента держит разбор: свежая правка туда — 409 ELEMENT_LOCKED', async () => {
    await rename('1', 'А', 7)
    await rename('1', 'Б', 7)

    const held = await rename('1', 'Г', 9)

    expect(held.status).toBe(409)
    expect(ProblemSchema.parse(await json(held))).toMatchObject({ code: 'EXCHANGE_ELEMENT_LOCKED' })
    expect(await node('1')).toMatchObject({ name: 'А' })

    setScenario('locked')
    const agent = await rename('3', 'Д', 7)
    expect(await json(agent)).toMatchObject({ status: 409, code: 'EXCHANGE_ELEMENT_LOCKED' })
  })

  it('пришедшее уже на месте — менять нечего: 422 NOTHING_CHANGED, столкновения нет', async () => {
    await rename('1', 'А', 7)

    const response = await rename('1', 'А', 7)

    expect(await json(response)).toMatchObject({ status: 422, code: 'EXCHANGE_NOTHING_CHANGED' })
    expect((await view()).version).toBe(8)
  })

  it('новый узел не сталкивается: номер выдаёт сервер — следующий за поздним', async () => {
    const add = (name: string, seen: number) =>
      change({
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin', name },
        expected_version: seen,
      })
    await add('А', 7)

    const response = await add('Б', 7)

    expect(await json(response)).toMatchObject({
      data: { n: 9, state: null, items: [{ ref: 'xpm:point:zapis-k-vrachu/19' }] },
    })
  })

  it('своё столкновение не отменить: на карту оно не встало — 409 UNDO_UNAVAILABLE', async () => {
    await rename('1', 'А', 7)
    await rename('1', 'Б', 7)

    const response = await change({
      action: 'undo',
      target: { ref: 'xpm:map:zapis-k-vrachu' },
      value: 9,
      expected_version: 9,
    })

    expect(await json(response)).toMatchObject({ status: 409, code: 'EXCHANGE_UNDO_UNAVAILABLE' })
    expect(await node('1')).toMatchObject({ name: 'А' })
  })
})

describe('разбор столкновения', () => {
  const rename = (id: string, value: string, seen: number) =>
    change({
      action: 'edit',
      target: { ref: `xpm:point:zapis-k-vrachu/${id}`, field: 'name' },
      value,
      expected_version: seen,
    })
  const decide = (n: number, decision: string, key = crypto.randomUUID(), load = LOAD) =>
    fetch(`${CLINIC()}/changes/${n}/decision`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, seen_load: load, request_id: key }),
    })
  const ViewSchema = z.object({
    data: z.object({
      version: z.number(),
      pending: z.array(z.looseObject({ n: z.number() })),
      locked: z.array(z.string()),
    }),
  })
  const view = async () => {
    const response = await fetch(CLINIC(), { credentials: 'include' })
    return ViewSchema.parse(await response.json()).data
  }
  const ref = 'xpm:point:zapis-k-vrachu/1'
  // Столкновение 10: «А» (8) и «В» (9) на карте, пришедшая «Б» — с вида 7.
  async function collide() {
    await rename('1', 'А', 7)
    await rename('1', 'В', 8)
    await rename('1', 'Б', 7)
  }

  it('подтвердить пришедшее: оно встаёт на место действующего, столкновение разобрано и снято с карты', async () => {
    await collide()

    const response = await decide(10, 'confirm')

    expect(await json(response)).toEqual({
      data: {
        n: 11,
        version: 11,
        state: null,
        items: [{ ref, field: 'name', op: 'изменение', before: 'В', after: 'Б' }],
        decided: { n: 10, state: 'подтверждено' },
      },
    })
    expect(await node('1')).toMatchObject({ name: 'Б' })
    const map = await view()
    expect(map.version).toBe(11)
    expect(map.pending.map(({ n }) => n)).not.toContain(10)
    expect(map.locked).not.toContain(ref)
  })

  it('оставить действующее: карта прежняя, элементы — столкновения как есть; повтор ключа — тот же разбор', async () => {
    await collide()
    const key = crypto.randomUUID()

    const response = await decide(10, 'reject', key)
    const again = await decide(10, 'reject', key)

    const answer = {
      data: {
        n: 11,
        version: 11,
        state: null,
        items: [{ ref, field: 'name', op: 'изменение', before: 'Хочу к врачу!', after: 'Б' }],
        decided: { n: 10, state: 'отклонено' },
      },
    }
    expect(await json(response)).toEqual(answer)
    expect(await json(again)).toEqual(answer)
    expect(await node('1')).toMatchObject({ name: 'В' })
    expect((await view()).version).toBe(11)
  })

  it('пришедшее уже на месте: подтверждение карту не меняет, элементы — как у отклонения', async () => {
    await collide()
    const row = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { content: (row?.content ?? '').replace('"name":"В"', '"name":"Б"') },
    })

    const response = await decide(10, 'confirm')

    expect(await json(response)).toMatchObject({
      data: {
        n: 11,
        items: [{ ref, before: 'Хочу к врачу!', after: 'Б' }],
        decided: { n: 10, state: 'подтверждено' },
      },
    })
    expect(await node('1')).toMatchObject({ name: 'Б' })
  })

  it('отказы: разобранное — 409 DECIDED, не столкновение — 409 NOT_PENDING, номера нет — 404, вид устарел — 409', async () => {
    await collide()
    await decide(10, 'reject')

    const code = async (response: Response) => ProblemSchema.parse(await json(response))
    expect(await code(await decide(10, 'confirm'))).toMatchObject({
      status: 409,
      code: 'EXCHANGE_CHANGE_DECIDED',
    })
    expect(await code(await decide(8, 'confirm'))).toMatchObject({
      status: 409,
      code: 'EXCHANGE_CHANGE_NOT_PENDING',
    })
    expect(await code(await decide(1, 'confirm'))).toMatchObject({
      code: 'EXCHANGE_CHANGE_NOT_PENDING',
    })
    expect(await code(await decide(99, 'confirm'))).toMatchObject({
      status: 404,
      code: 'EXCHANGE_CHANGE_NOT_FOUND',
    })
    await rename('2', 'Г', 11)
    await rename('2', 'Д', 7)
    expect(
      await code(await decide(13, 'confirm', crypto.randomUUID(), '2026-11-28T10:00:00Z')),
    ).toMatchObject({ status: 409, code: 'EXCHANGE_MAP_VIEW_STALE' })
  })

  it('подтверждение, после которого карта не по схеме, — 422; столкновение ждёт выбора', async () => {
    const place = (value: unknown, seen: number) =>
      change({
        action: 'edit',
        target: { ref, field: 'at' },
        value,
        expected_version: seen,
      })
    await place(5, 7)
    await place('x', 7)

    const response = await decide(9, 'confirm')

    expect(await json(response)).toMatchObject({ status: 422, code: 'EXCHANGE_INVALID_RESULT' })
    expect((await view()).pending.map(({ n }) => n)).toContain(9)
    expect(await node('1')).toMatchObject({ at: 5 })
  })
})
