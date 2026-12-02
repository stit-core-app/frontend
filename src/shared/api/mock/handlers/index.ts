import type { DB } from '../db'
import { type Scenario, scenarioName } from '../scenarios'
import { authHandlers } from './auth'
import { changeHandlers } from './changes'
import { faultHandlers } from './faults'
import { fileHandlers } from './files'
import { mapHandlers } from './maps'
import { projectHandlers } from './projects'

export function buildHandlers(db: DB, scenario: Scenario) {
  return [
    ...faultHandlers(scenarioName(scenario)),
    ...authHandlers(db),
    ...projectHandlers(db),
    ...mapHandlers(db),
    ...changeHandlers(db),
    ...fileHandlers(db, scenarioName(scenario)),
  ]
}
