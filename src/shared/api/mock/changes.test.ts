import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('authenticated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const CLINIC = () => `/api/projects/${idOf('klinika')}/maps/zapis-k-vrachu`

let requests = 0
const change = (body: Record<string, unknown>, path = CLINIC()) => {
  requests += 1
  return fetch(`${path}/changes`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expected_version: 7, request_id: `r${requests}`, ...body }),
  })
}

async function content() {
  const response = await fetch(CLINIC(), { credentials: 'include' })
  const { data } = (await response.json()) as {
    data: {
      version: number
      content: {
        nodes: { id: string; name: string; lane: string; at?: number }[]
        links: { from: string; to: string }[]
      }
    }
  }
  return data
}

const node = async (id: string) => (await content()).content.nodes.find((item) => item.id === id)

describe('правка карты', () => {
  it('добавление узла: id выдаёт сервер — следующий номер его вида; версия растёт, карта отдаёт новый узел', async () => {
    const response = await change({
      action: 'add',
      target: { ref: 'xpm:point:zapis-k-vrachu' },
      value: { type: 'point', lane: 'admin', name: 'Звонок', at: 3 },
    })

    expect(response.status).toBe(200)
    const after = { id: '18', type: 'point', lane: 'admin', name: 'Звонок', at: 3 }
    expect(await response.json()).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [{ ref: 'xpm:point:zapis-k-vrachu/18', op: 'добавление', after }],
      },
    })
    expect(await node('18')).toEqual(after)
    expect((await content()).version).toBe(8)
  })

  it('у триггера и события номер — со своей буквой', async () => {
    const add = async (type: string, version: number) => {
      const response = await change({
        action: 'add',
        target: { ref: `xpm:${type}:zapis-k-vrachu` },
        value: { type, lane: 'patient', name: 'Новый' },
        expected_version: version,
      })
      const { data } = (await response.json()) as { data: { items: { ref: string }[] } }
      return data.items[0]?.ref
    }

    expect(await add('trigger', 7)).toBe('xpm:trigger:zapis-k-vrachu/Т4')
    expect(await add('event', 8)).toBe('xpm:event:zapis-k-vrachu/С7')
  })

  it('изменение поля: прежнее и новое значение', async () => {
    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
      value: 'Надо к врачу',
    })

    expect(await response.json()).toMatchObject({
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
    expect((await node('1'))?.name).toBe('Надо к врачу')
  })

  it('соединение: линия встаёт в список линий карты', async () => {
    const link = { from: '1', to: '2', type: 'ток' }
    const response = await change({
      action: 'connect',
      target: { ref: 'xpm:map:zapis-k-vrachu', field: 'links' },
      value: link,
    })

    expect(await response.json()).toMatchObject({
      data: { items: [{ ref: 'xpm:map:zapis-k-vrachu', field: 'links', op: 'добавление' }] },
    })
    expect((await content()).content.links).toContainEqual(link)
  })

  it('перенос: дорожка и столбец узла', async () => {
    const response = await change({
      action: 'move',
      target: { ref: 'xpm:point:zapis-k-vrachu/2' },
      value: { lane: 'admin', at: 5 },
    })

    expect(await response.json()).toMatchObject({
      data: {
        items: [
          { field: 'lane', before: 'patient', after: 'admin' },
          { field: 'at', after: 5 },
        ],
      },
    })
    expect(await node('2')).toMatchObject({ lane: 'admin', at: 5 })
  })

  it('повтор с тем же ключом запроса — прежний ответ, карта меняется один раз', async () => {
    const send = () =>
      fetch(`${CLINIC()}/changes`, {
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          action: 'edit',
          target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
          value: 'Повтор',
          expected_version: 7,
          request_id: 'один-ключ',
        }),
      })

    const first: unknown = await (await send()).json()
    const second: unknown = await (await send()).json()

    expect(second).toEqual(first)
    expect((await content()).version).toBe(8)
  })

  it.each([
    [
      'устаревший вид — 409',
      {
        action: 'edit',
        target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'name' },
        value: 'А',
        expected_version: 6,
      },
      409,
      'STALE_VERSION',
    ],
    [
      'ссылка на дорожку, которой нет, — 422',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'нет', name: 'А' },
      },
      422,
      'REFERENCE_BROKEN',
    ],
    [
      'узел не того вида — 422',
      { action: 'edit', target: { ref: 'xpm:event:zapis-k-vrachu/1', field: 'name' }, value: 'А' },
      422,
      'REFERENCE_BROKEN',
    ],
    [
      'линия, которая уже есть, — 422',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: 'С1', to: '1', type: 'ток' },
      },
      422,
      'LINK_EXISTS',
    ],
    [
      'конец линии, которого нет, — 422',
      {
        action: 'connect',
        target: { ref: 'xpm:map:zapis-k-vrachu' },
        value: { from: '1', to: 'нет', type: 'ток' },
      },
      422,
      'REFERENCE_BROKEN',
    ],
    [
      'перенос на дорожку, которой нет, — 422',
      {
        action: 'move',
        target: { ref: 'xpm:point:zapis-k-vrachu/1' },
        value: { lane: 'нет', at: 0 },
      },
      422,
      'REFERENCE_BROKEN',
    ],
    [
      'поле id не меняют — 422',
      { action: 'edit', target: { ref: 'xpm:point:zapis-k-vrachu/1', field: 'id' }, value: '99' },
      422,
      'CHANGE_INVALID',
    ],
    [
      'поле не указано — 422',
      { action: 'edit', target: { ref: 'xpm:point:zapis-k-vrachu/1' }, value: 'А' },
      422,
      'CHANGE_INVALID',
    ],
    [
      'значение не по виду правки — 422',
      {
        action: 'add',
        target: { ref: 'xpm:point:zapis-k-vrachu' },
        value: { type: 'point', lane: 'admin' },
      },
      422,
      'CHANGE_INVALID',
    ],
    ['тело не по контракту — 422', { action: 'rename' }, 422, 'CHANGE_INVALID'],
  ])('%s, карта прежняя', async (_, body, status, code) => {
    const response = await change(body)

    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ status, code })
    expect((await content()).version).toBe(7)
  })

  it('карта только для чтения — 409; карты нет — 404; без входа — 401', async () => {
    const guide = `/api/projects/${idOf('stit-core')}/maps/kak-rabotat`
    const body = {
      action: 'edit',
      target: { ref: 'xpm:point:kak-rabotat/1', field: 'name' },
      value: 'А',
      expected_version: 1,
    }

    expect(await (await change(body, guide)).json()).toMatchObject({
      status: 409,
      code: 'READ_ONLY',
    })
    expect((await change(body, `/api/projects/${idOf('klinika')}/maps/net`)).status).toBe(404)
    db.session.deleteMany({ where: {} })
    expect((await change(body)).status).toBe(401)
  })
})
