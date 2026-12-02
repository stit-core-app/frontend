import type { TextKey } from '@/shared/i18n'
import type { XpmMap } from '../model/schema'

export type PassportField =
  | 'system'
  | 'purpose'
  | 'position'
  | 'modality'
  | 'perspective'
  | 'start'
  | 'end'
  | 'context'
  | 'authors'

// Подписи полей — те же в описании карты и на табличке.
export const PASSPORT_LABEL: Record<PassportField, TextKey> = {
  system: 'karta.podrobnosti-elementa.passport-system.label',
  purpose: 'karta.podrobnosti-elementa.passport-purpose.label',
  position: 'karta.podrobnosti-elementa.passport-position.label',
  modality: 'karta.karta-processa.modality.label',
  perspective: 'karta.podrobnosti-elementa.passport-perspective.label',
  start: 'karta.podrobnosti-elementa.passport-start.label',
  end: 'karta.podrobnosti-elementa.passport-end.label',
  context: 'karta.podrobnosti-elementa.passport-context.label',
  authors: 'karta.podrobnosti-elementa.passport-authors.label',
}

export interface PassportRow {
  field: PassportField
  // Авторов несколько — каждый своей строкой.
  value: string | readonly string[]
}

// Поля описания КПО по порядку: система, цель и позиция, модальность и перспектива, начало и конец процесса,
// контекст и авторы. Пустого поля нет.
export function passportRows(passport: XpmMap['map']): PassportRow[] {
  const rows: readonly (readonly [PassportField, string | readonly string[] | undefined])[] = [
    ['system', passport.system],
    ['purpose', passport.purpose],
    ['position', passport.position],
    ['modality', passport.modality],
    ['perspective', passport.perspective],
    ['start', passport.boundary?.start],
    ['end', passport.boundary?.end],
    ['context', passport.context],
    ['authors', passport.authors],
  ]
  return rows.flatMap(([field, value]) =>
    value === undefined || value.length === 0 ? [] : [{ field, value }],
  )
}
