import type { DB } from '../db'
import type { Scenario } from '../scenarios'
import { authHandlers } from './auth'
import { changeHandlers } from './changes'
import { faultHandlers } from './faults'
import { fileHandlers } from './files'
import type { Journal } from './journal'
import { mapHandlers } from './maps'
import { projectHandlers } from './projects'
import { syncHandlers } from './sync'

export function buildHandlers(db: DB, scenario: Scenario) {
  // Журнал правок общий у карты и правки: столкновения правки карта отдаёт в pending.
  const journal: Journal = new Map()
  return [
    ...faultHandlers(scenario),
    ...authHandlers(db),
    ...projectHandlers(db),
    ...mapHandlers(db, journal),
    ...changeHandlers(db, journal),
    ...fileHandlers(db, scenario),
    ...syncHandlers(db, scenario),
  ]
}
