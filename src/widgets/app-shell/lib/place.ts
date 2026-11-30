import type { MapRef } from '../model/store'

export type Place =
  | { kind: 'map'; project: string; map: string }
  | { kind: 'project'; project: string }
  | { kind: 'projects' }

// Куда ведут «Карта» и «Файлы»: к открытой карте, иначе — к открытой последней, если она из этого же проекта.
// Такой карты нет — туда, где её выбирают: к картам проекта, а без проекта — к списку проектов.
export function placeOf(
  here: { project: string | undefined; map: string | undefined },
  last: MapRef | null,
): Place {
  if (here.project !== undefined && here.map !== undefined) {
    return { kind: 'map', project: here.project, map: here.map }
  }
  if (last && (here.project === undefined || here.project === last.project)) {
    return { kind: 'map', project: last.project, map: last.map }
  }
  if (here.project !== undefined) return { kind: 'project', project: here.project }
  return { kind: 'projects' }
}
