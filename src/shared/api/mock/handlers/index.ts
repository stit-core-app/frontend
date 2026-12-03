import type { DB } from '../db'
import type { Scenario } from '../scenarios'
import { authHandlers } from './auth'
import { changeHandlers } from './changes'
import { commentHandlers, commentStore } from './comments'
import { faultHandlers } from './faults'
import { fileHandlers } from './files'
import { findingHandlers } from './findings'
import type { Journal } from './journal'
import { mapHandlers } from './maps'
import { projectHandlers } from './projects'
import { syncHandlers } from './sync'

export function buildHandlers(db: DB, scenario: Scenario) {
  // Журнал правок общий у проекта, карты и правки: правки без ответа считают по нему.
  const journal: Journal = new Map()
  const comments = commentStore(db)
  return [
    ...faultHandlers(scenario),
    ...authHandlers(db),
    ...projectHandlers(db, journal),
    ...mapHandlers(db, journal, comments),
    ...changeHandlers(db, journal),
    ...commentHandlers(db, comments),
    ...findingHandlers(db),
    ...fileHandlers(db, scenario),
    ...syncHandlers(db, scenario),
  ]
}
