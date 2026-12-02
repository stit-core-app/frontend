import type { DB } from '../db'
import { CLINIC_ID, makeSession, makeUser, seedOverflow, seedProjects } from '../seeds/factories'

// Сценарии демо-данных — закрытый список FSD-карты кабинета (shared-api, «Сценарии данных»). Данные сценария сеет
// loadScenario, сбои ответов — обработчики сценария (handlers/faults.ts).
export const SCENARIOS = [
  'empty',
  'populated',
  'overflow-many',
  'loading-initial',
  'error-load',
  'partial-failure',
  'not-found',
  'archived-deleted',
  'read-only',
  'locked',
  'stale',
  'offline',
  'error-action',
] as const

export type ScenarioName = (typeof SCENARIOS)[number]

// Вход — не сценарий: те же данные смотрят и вошедший, и гость.
export interface ScenarioOptions {
  signedIn?: boolean
}

// Псевдонимы: authenticated — populated со входом, error — error-load.
const ALIASES = {
  authenticated: { scenario: 'populated', signedIn: true },
  error: { scenario: 'error-load' },
} as const satisfies Record<string, ScenarioOptions & { scenario: ScenarioName }>

export type Scenario = ScenarioName | keyof typeof ALIASES

// Имена cookie — как у бэкенда; их читают обработчики mock-слоя и сервер дыма.
export const ACCESS_COOKIE = 'access_token'
export const REFRESH_COOKIE = 'refresh_token'

// Без входа по умолчанию — empty и populated: на них стоят тесты гостя. Остальные сценарии — состояния экранов
// кабинета, их смотрят вошедшим.
const GUESTS: ReadonlySet<ScenarioName> = new Set(['empty', 'populated'])

const isAlias = (scenario: Scenario): scenario is keyof typeof ALIASES =>
  Object.hasOwn(ALIASES, scenario)

// Сценарий списка за именем или псевдонимом и вход, который задаёт псевдоним.
function unalias(scenario: Scenario): ScenarioOptions & { scenario: ScenarioName } {
  return isAlias(scenario) ? ALIASES[scenario] : { scenario }
}

export const scenarioName = (scenario: Scenario): ScenarioName => unalias(scenario).scenario

export function loadScenario(db: DB, scenario: Scenario, options: ScenarioOptions = {}): void {
  const named = { ...unalias(scenario), ...options }
  const signedIn = named.signedIn ?? !GUESTS.has(named.scenario)
  resetDb(db)
  // Вход один: почта me@example.com, пароль password123.
  const me = makeUser(db, { email: 'me@example.com', password: 'password123', name: 'Я' })
  if (named.scenario !== 'empty') seedProjects(db)
  shape(db, named.scenario)
  // Хендлеры ищут вход по cookie — «уже вошёл» требует и cookie в браузере.
  setSessionCookies(signedIn ? makeSession(db, me.id, 'bootstrap') : null)
}

const CLINIC = { projectId: { equals: CLINIC_ID } }
const CLINIC_VISIT = { ...CLINIC, map: { equals: 'zapis-k-vrachu' } }

// Чем сценарий отличается от наполненной базы данными; сбои ответов — в handlers/faults.ts. partial-failure и stale
// данными не отличаются: комментариев, находок и живых обновлений карты у API ещё нет.
function shape(db: DB, scenario: ScenarioName): void {
  switch (scenario) {
    case 'overflow-many':
      seedOverflow(db)
      return
    case 'not-found':
      db.map.delete({ where: CLINIC_VISIT })
      return
    case 'archived-deleted':
      db.project.update({ where: { id: { equals: CLINIC_ID } }, data: { state: 'archived' } })
      return
    case 'read-only':
      db.map.updateMany({ where: CLINIC, data: { status: 'stable', readOnly: true } })
      return
    case 'locked':
      // Неразобранные правки агента запирают свои элементы: точку 3, поле которой правил агент, и точку 13.1,
      // которую он добавил, — целиком.
      db.map.update({
        where: CLINIC_VISIT,
        data: { locked: ['xpm:point:zapis-k-vrachu/3', 'xpm:point:zapis-k-vrachu/13.1'] },
      })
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

// В node-тестах (msw/node) document нет — cookie актуальна только в браузере. Стирает срок в прошлом: с Max-Age=0
// happy-dom держит пустую cookie до конца миллисекунды, и чтение сразу за сменой сценария её видит.
function setSessionCookies(session: { access: string; refresh: string } | null) {
  if (typeof document === 'undefined') return
  for (const [name, value] of [
    [ACCESS_COOKIE, session?.access],
    [REFRESH_COOKIE, session?.refresh],
  ] as const) {
    document.cookie =
      value === undefined
        ? `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
        : `${name}=${value}; Path=/; SameSite=Strict`
  }
}
