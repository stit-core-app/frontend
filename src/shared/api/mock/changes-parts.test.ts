import { z } from 'zod'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const LOAD = '2026-11-29T10:00:00Z'
const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const CLINIC = () => `/api/projects/${idOf('clinic')}/maps/zapis-k-vrachu`

const change = (body: Record<string, unknown>) =>
  fetch(`${CLINIC()}/changes`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      expected_version: 7,
      seen_load: LOAD,
      request_id: crypto.randomUUID(),
      ...body,
    }),
  })

const Parts = z.array(z.looseObject({ id: z.string() })).optional()
const MapSchema = z.object({
  data: z.object({ content: z.object({ stages: Parts, zones: Parts, corridors: Parts }) }),
})

async function content() {
  const response = await fetch(CLINIC(), { credentials: 'include' })
  return MapSchema.parse(await response.json()).data.content
}

const json = async (response: Response): Promise<unknown> => response.json()

describe('правка карты: этап, серая зона и коридор', () => {
  it('новая серая зона — в конце списка зон, id — следующий номер с буквой z; первым полем', async () => {
    const response = await change({
      action: 'add',
      target: { ref: 'xpm:zone:zapis-k-vrachu' },
      value: { kind: 'серая зона', from: '4', to: '5', lanes: ['admin'] },
    })

    const after = { id: 'z3', kind: 'серая зона', from: '4', to: '5', lanes: ['admin'] }
    expect(await json(response)).toEqual({
      data: {
        n: 8,
        version: 8,
        state: null,
        items: [{ ref: 'xpm:zone:zapis-k-vrachu/z3', op: 'добавление', after }],
      },
    })
    const zones = (await content()).zones ?? []
    expect(zones.at(-1)).toEqual(after)
    expect(Object.keys(zones.at(-1) ?? {})).toEqual(['id', 'kind', 'from', 'to', 'lanes'])
  })

  it('коридор — k с номером, этап — s с номером; карте без этих списков список заводится', async () => {
    const corridor = await change({
      action: 'add',
      target: { ref: 'xpm:corridor:zapis-k-vrachu' },
      value: { from: 'С4', event: 'С5' },
    })
    expect(await json(corridor)).toMatchObject({
      data: { items: [{ ref: 'xpm:corridor:zapis-k-vrachu/k2', after: { id: 'k2' } }] },
    })

    const stage = await change({
      action: 'add',
      target: { ref: 'xpm:stage:zapis-k-vrachu' },
      value: { name: 'Отзыв', from: 'С6' },
      expected_version: 8,
    })
    expect(await json(stage)).toMatchObject({
      data: { items: [{ ref: 'xpm:stage:zapis-k-vrachu/s1', after: { id: 's1', from: 'С6' } }] },
    })
    expect((await content()).stages?.at(-1)).toEqual({ id: 's1', name: 'Отзыв', from: 'С6' })

    const map = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
    const bare = { ...z.looseObject({}).parse(JSON.parse(map?.content ?? '{}')), stages: undefined }
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { content: JSON.stringify(bare) },
    })
    const first = await change({
      action: 'add',
      target: { ref: 'xpm:stage:zapis-k-vrachu' },
      value: { name: 'Начало', from: '1' },
      expected_version: 9,
    })
    expect(await json(first)).toMatchObject({ data: { items: [{ after: { id: 's1' } }] } })
    expect((await content()).stages).toEqual([{ id: 's1', name: 'Начало', from: '1' }])
  })

  it.each([
    [
      'ссылка на узел, которого нет',
      { kind: 'серая зона', from: '4', to: '99' },
      422,
      'EXCHANGE_REFERENCE_BROKEN',
    ],
    ['нет последней точки', { kind: 'серая зона', from: '4' }, 422, 'EXCHANGE_CHANGE_INVALID'],
    ['пустая ссылка', { kind: 'серая зона', from: '', to: '5' }, 422, 'EXCHANGE_CHANGE_INVALID'],
    [
      'id в значении',
      { id: 'z9', kind: 'серая зона', from: '4', to: '5' },
      422,
      'EXCHANGE_CHANGE_INVALID',
    ],
  ])('%s — %i %s, зон прежние две', async (_, value, status, code) => {
    const response = await change({
      action: 'add',
      target: { ref: 'xpm:zone:zapis-k-vrachu' },
      value,
    })

    expect(response.status).toBe(status)
    expect(await json(response)).toMatchObject({ code })
    expect((await content()).zones?.map(({ id }) => id)).toEqual(['z1', 'z2'])
  })

  it('id из адреса: свободный — берётся, занятый — 409 ID_TAKEN', async () => {
    const taken = await change({
      action: 'add',
      target: { ref: 'xpm:corridor:zapis-k-vrachu/k1' },
      value: { from: 'С4', event: 'С5' },
    })
    expect(taken.status).toBe(409)
    expect(await json(taken)).toMatchObject({ code: 'EXCHANGE_ID_TAKEN' })

    const own = await change({
      action: 'add',
      target: { ref: 'xpm:corridor:zapis-k-vrachu/k7' },
      value: { from: 'С4', event: 'С5' },
    })
    expect(await json(own)).toMatchObject({ data: { items: [{ after: { id: 'k7' } }] } })
  })

  it('список зон убрали после правки — отмена 409 ELEMENT_CHANGED', async () => {
    await change({
      action: 'add',
      target: { ref: 'xpm:zone:zapis-k-vrachu' },
      value: { kind: 'серая зона', from: '4', to: '5' },
    })
    const map = db.map.findFirst({ where: { map: { equals: 'zapis-k-vrachu' } } })
    const bare = { ...z.looseObject({}).parse(JSON.parse(map?.content ?? '{}')), zones: undefined }
    db.map.update({
      where: { map: { equals: 'zapis-k-vrachu' } },
      data: { content: JSON.stringify(bare) },
    })

    const back = await change({
      action: 'undo',
      target: { ref: 'xpm:map:zapis-k-vrachu' },
      value: 8,
      expected_version: 8,
    })

    expect(back.status).toBe(409)
    expect(await json(back)).toMatchObject({ code: 'EXCHANGE_ELEMENT_CHANGED' })
  })

  it('отмена новой зоны убирает её из списка', async () => {
    await change({
      action: 'add',
      target: { ref: 'xpm:zone:zapis-k-vrachu' },
      value: { kind: 'серая зона', from: '4', to: '5', lanes: ['admin'] },
    })

    const back = await change({
      action: 'undo',
      target: { ref: 'xpm:map:zapis-k-vrachu' },
      value: 8,
      expected_version: 8,
    })

    expect(await json(back)).toMatchObject({
      data: { items: [{ ref: 'xpm:zone:zapis-k-vrachu/z3', op: 'удаление' }] },
    })
    expect((await content()).zones?.map(({ id }) => id)).toEqual(['z1', 'z2'])
  })

  it('участок зоны правят полем: до и после — в элементе правки, отмена возвращает прежнее', async () => {
    const response = await change({
      action: 'edit',
      target: { ref: 'xpm:zone:zapis-k-vrachu/z1', field: 'from' },
      value: '4',
    })

    expect(await json(response)).toMatchObject({
      data: {
        items: [
          {
            ref: 'xpm:zone:zapis-k-vrachu/z1',
            field: 'from',
            op: 'изменение',
            before: '14',
            after: '4',
          },
        ],
      },
    })
    expect((await content()).zones?.[0]).toMatchObject({ from: '4', to: '15' })

    await change({
      action: 'undo',
      target: { ref: 'xpm:map:zapis-k-vrachu' },
      value: 8,
      expected_version: 8,
    })
    expect((await content()).zones?.[0]).toMatchObject({ from: '14', to: '15' })
  })

  it('участок, который ссылается на узел или дорожку, которых нет, — 422; зона прежняя', async () => {
    for (const [field, value] of [
      ['to', 'нет'],
      ['lanes', ['admin', 'нет']],
    ] as const) {
      const response = await change({
        action: 'edit',
        target: { ref: 'xpm:zone:zapis-k-vrachu/z1', field },
        value,
      })
      expect(response.status).toBe(422)
      expect(await json(response)).toMatchObject({ code: 'EXCHANGE_CHANGE_INVALID' })
    }
    const missing = await change({
      action: 'edit',
      target: { ref: 'xpm:zone:zapis-k-vrachu/z9', field: 'from' },
      value: '4',
    })
    expect(missing.status).toBe(404)
    expect((await content()).zones?.[0]).toMatchObject({ to: '15', lanes: ['admin', 'doctor'] })
  })
})
