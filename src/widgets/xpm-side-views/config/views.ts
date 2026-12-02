import type { TextKey } from '@/shared/i18n'

// Порядок — как в группе «Сведения» островка.
export const SIDE_VIEWS = ['summary', 'legend'] as const

export type SideView = (typeof SIDE_VIEWS)[number]

// Вид справа открыт один: на его панель указывает иконка островка, которая его открыла.
export const VIEW_ID = 'xpm-side-view'

// Значок — пути Tabler 24 × 24 со штрихом 2: и на островке, и в шапке вида.
export const VIEWS: Record<SideView, { tool: TextKey; title: TextKey; icon: readonly string[] }> = {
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
}
