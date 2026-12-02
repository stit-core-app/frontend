import type { DB } from '../db'
import { makeSession, makeUser, seedProjects } from '../seeds/factories'

export type Scenario = 'empty' | 'populated' | 'authenticated' | 'error'

// Имена cookie — как у бэкенда; их читают обработчики mock-слоя и сервер дыма.
export const ACCESS_COOKIE = 'access_token'
export const REFRESH_COOKIE = 'refresh_token'

export function loadScenario(db: DB, scenario: Scenario): void {
  resetDb(db)
  switch (scenario) {
    case 'empty':
      return
    case 'populated':
      seedPopulated(db)
      return
    case 'authenticated':
      seedAuthenticated(db)
      return
    case 'error':
      return
  }
}

function resetDb(db: DB) {
  db.user.deleteMany({ where: {} })
  db.session.deleteMany({ where: {} })
  db.project.deleteMany({ where: {} })
  db.map.deleteMany({ where: {} })
  setSessionCookies(null)
}

// Вход один: почта me@example.com, пароль password123.
function makeMe(db: DB) {
  return makeUser(db, { email: 'me@example.com', password: 'password123', name: 'Я' })
}

function seedPopulated(db: DB) {
  makeMe(db)
  seedProjects(db)
}

function seedAuthenticated(db: DB) {
  const me = makeMe(db)
  const session = makeSession(db, me.id, 'bootstrap')
  seedProjects(db)
  // Хендлеры ищут вход по cookie — «уже вошёл» требует и cookie в браузере.
  setSessionCookies(session)
}

// В node-тестах (msw/node) document нет — cookie актуальна только в браузере.
function setSessionCookies(session: { access: string; refresh: string } | null) {
  if (typeof document === 'undefined') return
  for (const [name, value] of [
    [ACCESS_COOKIE, session?.access],
    [REFRESH_COOKIE, session?.refresh],
  ] as const) {
    document.cookie =
      value === undefined
        ? `${name}=; Path=/; Max-Age=0`
        : `${name}=${value}; Path=/; SameSite=Strict`
  }
}
