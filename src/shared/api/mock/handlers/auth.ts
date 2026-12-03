import { HttpResponse, http } from 'msw'
import { z } from 'zod'
import type { DB } from '../db'
import { makeSession } from '../seeds/factories'
import { problem, sessionByRefresh, sessionCookies, signedIn, unauthorized } from './session'

type User = NonNullable<ReturnType<typeof signedIn>>

// Учётная запись — как её отдаёт users бэкенда. Версию записи мок не ведёт.
const viewOf = (user: User) => ({
  data: {
    id: user.id,
    email: user.email,
    email_verified: true,
    name: user.name,
    role: 'admin',
    status: 'active',
    version: 1,
    created_at: user.createdAt,
    updated_at: user.createdAt,
  },
})

const UpdateSchema = z.strictObject({
  name: z.string().optional(),
  status: z.enum(['active', 'blocked']).optional(),
  version: z.number().int(),
})

export function authHandlers(db: DB) {
  return [
    http.post('/api/auth/login', async ({ request }) => {
      const body = (await request.json()) as { email: string; password: string }
      const user = db.user.findFirst({
        where: { email: { equals: body.email }, password: { equals: body.password } },
      })
      if (!user) return unauthorized('INVALID_CREDENTIALS')
      const session = makeSession(db, user.id)
      return HttpResponse.json(
        { data: { id: user.id, email: user.email, name: user.name, role: 'admin' } },
        { headers: sessionCookies(session) },
      )
    }),

    // Обновление меняет обе cookie: прежняя пара больше не входит.
    http.post('/api/auth/refresh', ({ cookies }) => {
      const session = sessionByRefresh(db, cookies)
      if (!session) return unauthorized()
      db.session.delete({ where: { access: { equals: session.access } } })
      const next = makeSession(db, session.userId)
      return new HttpResponse(null, { status: 204, headers: sessionCookies(next) })
    }),

    http.post('/api/auth/logout', ({ cookies }) => {
      const session = sessionByRefresh(db, cookies)
      if (session) db.session.delete({ where: { access: { equals: session.access } } })
      return new HttpResponse(null, { status: 204, headers: sessionCookies(null) })
    }),

    http.get('/api/users/me', ({ cookies }) => {
      const user = signedIn(db, cookies)
      if (!user) return unauthorized()
      return HttpResponse.json(viewOf(user))
    }),

    // Подпись кабинета — имя учётной записи: его меняют только себе.
    http.patch('/api/users/:id', async ({ params, request, cookies }) => {
      const user = signedIn(db, cookies)
      if (!user) return unauthorized()
      if (String(params.id) !== user.id) return problem(403, 'Forbidden', 'FORBIDDEN')
      const body = UpdateSchema.safeParse(await request.json().catch(() => null)).data
      if (!body) return problem(422, 'Unprocessable Entity', 'VALIDATION_FAILED')
      if (body.name === undefined) return problem(400, 'Bad Request', 'USER_NO_UPDATE_FIELDS')
      const name = body.name.trim()
      if (name === '' || name.length > 200) {
        return problem(
          422,
          'Unprocessable Entity',
          'USER_INVALID_NAME',
          'Имя пустое, длиннее 200 знаков или содержит недопустимый символ. Укажите имя от 1 до 200 знаков.',
        )
      }
      const saved = db.user.update({ where: { id: { equals: user.id } }, data: { name } })
      return HttpResponse.json(viewOf(saved ?? user))
    }),
  ]
}
