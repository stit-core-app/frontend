import { z } from 'zod'
import { db, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const idOf = (org: string) => db.project.findFirst({ where: { org: { equals: org } } })?.id ?? ''
const post = (path: string, body: unknown) =>
  fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const create = (body: Record<string, unknown>) =>
  post(`/api/projects/${idOf('clinic')}/maps`, { request_id: crypto.randomUUID(), ...body })
const CardSchema = z.object({ data: z.looseObject({ map: z.string(), version: z.number() }) })
const ContentSchema = z.object({
  data: z.object({
    content: z.object({
      map: z.record(z.string(), z.unknown()),
      lanes: z.array(z.looseObject({ name: z.string() })),
    }),
  }),
})

describe('архив проекта в моке', () => {
  it('проект заказчика уходит в архив и возвращается; встроенный — 409, проекта нет — 404, тело не по схеме — 422', async () => {
    db.project.create({
      id: 'id-zdorovie',
      org: 'zdorovie',
      name: 'Здоровье',
      origin: 'connected',
      state: 'active',
    })

    expect((await post('/api/projects/id-zdorovie/state', { state: 'archived' })).status).toBe(200)
    expect(db.project.findFirst({ where: { org: { equals: 'zdorovie' } } })?.state).toBe('archived')
    expect((await post('/api/projects/id-zdorovie/state', { state: 'active' })).status).toBe(200)
    expect(db.project.findFirst({ where: { org: { equals: 'zdorovie' } } })?.state).toBe('active')

    const builtin = await post(`/api/projects/${idOf('clinic')}/state`, { state: 'archived' })
    expect(builtin.status).toBe(409)
    expect(await builtin.json()).toMatchObject({ code: 'PROJECT_BUILTIN' })
    expect((await post('/api/projects/net/state', { state: 'archived' })).status).toBe(404)
    expect((await post('/api/projects/id-zdorovie/state', { state: 'deleted' })).status).toBe(422)
    db.session.deleteMany({ where: {} })
    expect((await post('/api/projects/id-zdorovie/state', { state: 'archived' })).status).toBe(401)
  })
})

describe('новая карта в моке', () => {
  it('адрес — из названия транслитом, занятый — с суффиксом; паспорт и первая дорожка — в содержании', async () => {
    const first = CardSchema.parse(
      await (
        await create({ name: 'Выписка рецепта', modality: 'как будет', purpose: 'Быстрее' })
      ).json(),
    )
    const second = CardSchema.parse(
      await (await create({ name: 'Выписка рецепта', modality: 'как есть' })).json(),
    )

    expect(first.data).toMatchObject({ map: 'vypiska-recepta', version: 1 })
    expect(second.data.map).toBe('vypiska-recepta-2')
    const opened = await fetch(`/api/projects/${idOf('clinic')}/maps/vypiska-recepta`, {
      credentials: 'include',
    })
    const { content } = ContentSchema.parse(await opened.json()).data
    expect(content.map).toMatchObject({
      name: 'Выписка рецепта',
      modality: 'как будет',
      purpose: 'Быстрее',
    })
    expect(content.lanes.map(({ name }) => name)).toEqual(['Потребитель'])
  })

  it('повтор ключа: то же тело — та же карта, другое — 422; без названия — 422, проект в архиве — 409, без входа — 401', async () => {
    const body = { name: 'Выписка рецепта', modality: 'гибрид', request_id: 'povtor' }
    const path = `/api/projects/${idOf('clinic')}/maps`

    const once = CardSchema.parse(await (await post(path, body)).json())
    const again = CardSchema.parse(await (await post(path, body)).json())
    expect(again.data.map).toBe(once.data.map)
    expect((await post(path, { ...body, modality: 'как есть' })).status).toBe(422)
    expect((await create({ name: '!!!', modality: 'как есть' })).status).toBe(422)
    expect((await create({ modality: 'как есть' })).status).toBe(422)
    expect((await post('/api/projects/net/maps', body)).status).toBe(404)

    db.project.update({ where: { org: { equals: 'clinic' } }, data: { state: 'archived' } })
    expect((await create({ name: 'Ещё карта', modality: 'как есть' })).status).toBe(409)
    db.session.deleteMany({ where: {} })
    expect((await create({ name: 'Ещё карта', modality: 'как есть' })).status).toBe(401)
  })
})
