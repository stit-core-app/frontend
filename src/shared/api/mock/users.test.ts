import { z } from 'zod'
import { db, setScenario, setupMockApi } from '@/shared/lib/testing'

setupMockApi('populated')

const me = () => db.user.findFirst({ where: { email: { equals: 'me@example.com' } } })
const patch = (body: unknown, id = me()?.id ?? '') =>
  fetch(`/api/users/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

// Ответ ручки — в форме бэкенда: тест читает его своей схемой, без приведения к типу.
const User = z.object({ data: z.object({ id: z.string(), name: z.string(), version: z.number() }) })
const Problem = z.object({ code: z.string() })
const codeOf = async (response: Response) => Problem.parse(await response.json()).code

describe('updateUser', () => {
  it('подпись — имя учётной записи без пробелов по краям; users/me отдаёт новое', async () => {
    const response = await patch({ name: '  аналитик студии ', version: 1 })
    expect(User.parse(await response.json()).data).toMatchObject({
      id: me()?.id,
      name: 'аналитик студии',
    })
    const after = User.parse(await (await fetch('/api/users/me')).json())
    expect(after.data.name).toBe('аналитик студии')
  })

  it('отказы: чужая запись — 403, без имени — 400, пустое и длинное имя — 422 USER_INVALID_NAME', async () => {
    const other = await patch({ name: 'Я', version: 1 }, 'kto-to')
    expect(other.status).toBe(403)
    expect(await codeOf(other)).toBe('FORBIDDEN')

    const nothing = await patch({ version: 1 })
    expect(nothing.status).toBe(400)
    expect(await codeOf(nothing)).toBe('USER_NO_UPDATE_FIELDS')

    for (const name of ['   ', 'я'.repeat(201)]) {
      const invalid = await patch({ name, version: 1 })
      expect(invalid.status).toBe(422)
      expect(await codeOf(invalid)).toBe('USER_INVALID_NAME')
    }
    expect(me()?.name).toBe('Я')
  })

  it('тело не по контракту и не JSON — 422; без входа — 401', async () => {
    expect((await patch({ name: 'Я' })).status).toBe(422)
    expect((await patch('не JSON')).status).toBe(422)

    setScenario('populated', { signedIn: false })
    expect((await patch({ name: 'Я', version: 1 })).status).toBe(401)
  })
})

describe('правка без подписи', () => {
  it('имя учётной записи пустое — 409 EXCHANGE_NO_SIGNATURE', async () => {
    db.user.update({ where: { email: { equals: 'me@example.com' } }, data: { name: ' ' } })
    const clinic = db.project.findFirst({ where: { org: { equals: 'clinic' } } })?.id ?? ''
    const response = await fetch(`/api/projects/${clinic}/maps/zapis-k-vrachu/changes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'edit',
        target: { ref: 'xpm:event:zapis-k-vrachu/С1', field: 'name' },
        value: 'Симптомы',
        expected_version: 7,
        seen_load: null,
        request_id: crypto.randomUUID(),
      }),
    })
    expect(response.status).toBe(409)
    expect(await codeOf(response)).toBe('EXCHANGE_NO_SIGNATURE')
  })
})
