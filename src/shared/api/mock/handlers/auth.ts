import { HttpResponse, http } from 'msw'
import type { DB } from '../db'
import { makeSession } from '../seeds/factories'
import { sessionByRefresh, sessionCookies, signedIn, unauthorized } from './session'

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
      return HttpResponse.json({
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
    }),
  ]
}
