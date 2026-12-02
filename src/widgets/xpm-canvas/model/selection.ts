// Что выбрано на карте: узел или дорожка.
export interface MapSelection {
  kind: 'node' | 'lane'
  id: string
}

// null — выбор снят.
export type Select = (selection: MapSelection | null) => void
