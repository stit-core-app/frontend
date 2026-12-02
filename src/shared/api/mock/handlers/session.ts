import { HttpResponse } from 'msw'
import type { DB } from '../db'
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../scenarios'

type Cookies = Record<string, string>

// Пользователь по cookie доступа — как его находит бэкенд; нет входа — null, ручка отвечает 401.
export function signedIn(db: DB, cookies: Cookies) {
  const access = cookies[ACCESS_COOKIE]
  const session = access ? db.session.findFirst({ where: { access: { equals: access } } }) : null
  return session ? db.user.findFirst({ where: { id: { equals: session.userId } } }) : null
}

export function sessionByRefresh(db: DB, cookies: Cookies) {
  const refresh = cookies[REFRESH_COOKIE]
  return refresh ? db.session.findFirst({ where: { refresh: { equals: refresh } } }) : null
}

// Cookie входа. В браузере mock-слоя их кладёт в document.cookie сам MSW — без HttpOnly: такую браузер не примет.
export function sessionCookies(session: { access: string; refresh: string } | null): Headers {
  const headers = new Headers()
  for (const [name, value] of [
    [ACCESS_COOKIE, session?.access],
    [REFRESH_COOKIE, session?.refresh],
  ] as const) {
    headers.append(
      'Set-Cookie',
      value === undefined
        ? `${name}=; Path=/; Max-Age=0`
        : `${name}=${value}; Path=/; SameSite=Strict`,
    )
  }
  return headers
}

// Ошибка — в форме ответа бэкенда (APIError): код ответа, заголовок и код причины.
const problem = (status: number, title: string, code: string) =>
  HttpResponse.json({ status, title, code }, { status })

export const unauthorized = (code = 'UNAUTHORIZED') => problem(401, 'Unauthorized', code)
export const notFound = () => problem(404, 'Not Found', 'NOT_FOUND')
export const conflict = (code: string) => problem(409, 'Conflict', code)
export const unprocessable = (code: string) => problem(422, 'Unprocessable Entity', code)
