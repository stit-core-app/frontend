import type { XpmMap } from '@/entities/xpm-map'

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
