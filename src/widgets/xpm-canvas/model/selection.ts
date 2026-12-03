import type { Wire } from '../lib/model'

// Что выбрано на карте: узел, дорожка, линия, зона или коридор. У линии id — её концы через «>».
export interface MapSelection {
  kind: 'node' | 'lane' | 'link' | 'zone' | 'corridor'
  id: string
}

export const lineId = ({ from, to }: Pick<Wire, 'from' | 'to'>) => `${from}>${to}`

// null — выбор снят.
export type Select = (selection: MapSelection | null) => void
