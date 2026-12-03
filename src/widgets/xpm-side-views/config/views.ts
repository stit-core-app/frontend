import type { TextKey } from '@/shared/i18n'

// Порядок — как в группе «Сведения» островка. Поиск открывает лупа в «Движении по карте».
export const SIDE_VIEWS = ['comments', 'findings', 'summary', 'legend'] as const

export type SideView = (typeof SIDE_VIEWS)[number] | 'search'

// Вид справа открыт один: на его панель указывает иконка островка, которая его открыла.
export const VIEW_ID = 'xpm-side-view'

// Поле поиска: «/» на карте ставит курсор в него.
export const SEARCH_FIELD_ID = 'xpm-search-field'

interface ViewTool {
  // Имя кнопки для чтеца; подсказка — tip, если она другая.
  tool: TextKey
  tip?: TextKey
  keys?: string
  title: TextKey
  // Значок — пути Tabler 24 × 24 со штрихом 2: и на островке, и в шапке вида.
  icon: readonly string[]
}

export const VIEWS: Record<SideView, ViewTool> = {
  comments: {
    tool: 'karta.kommentarii-karty.title.section-title',
    title: 'karta.kommentarii-karty.title.section-title',
    icon: [
      'M8 9h8',
      'M8 13h6',
      'M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z',
    ],
  },
  findings: {
    tool: 'karta.holst.findings-open.action',
    title: 'karta.nakhodki-i-probely.title.section-title',
    icon: [
      'M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2',
      'M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2',
      'M9 14l2 2l4 -4',
    ],
  },
  summary: {
    tool: 'karta.holst.summary-open.tooltip',
    title: 'karta.holst.summary-open.tooltip',
    icon: ['M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0', 'M12 9h.01', 'M11 12h1v4h1'],
  },
  legend: {
    tool: 'karta.holst.legend-open.tooltip',
    title: 'karta.karta-processa.legend.section-title',
    icon: [
      'M13 5h8',
      'M13 9h5',
      'M13 15h8',
      'M13 19h5',
      'M3 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z',
      'M3 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z',
    ],
  },
  search: {
    tool: 'karta.poisk-po-karte.title.section-title',
    tip: 'karta.poisk-po-karte.open.tooltip',
    keys: '/',
    title: 'karta.poisk-po-karte.title.section-title',
    icon: ['M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'M21 21l-6 -6'],
  },
}
