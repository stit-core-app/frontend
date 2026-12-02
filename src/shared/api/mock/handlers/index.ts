import type { DB } from '../db'
import { authHandlers } from './auth'
import { changeHandlers } from './changes'
import { errorHandlers } from './error'
import { mapHandlers } from './maps'
import { projectHandlers } from './projects'

export function buildHandlers(db: DB, errorMode: boolean) {
  if (errorMode) return errorHandlers()
  return [...authHandlers(db), ...projectHandlers(db), ...mapHandlers(db), ...changeHandlers(db)]
}
