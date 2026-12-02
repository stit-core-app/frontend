import type { ReactNode } from 'react'
import { t } from '@/shared/i18n'
import { SIDE_VIEWS, type SideView, VIEW_ID, VIEWS } from '../config/views'

// Кнопка вида — по форме инструмента островка полотна: страница отдаёт кнопки островку.
export interface SideViewTool {
  key: string
  label: string
  icon: ReactNode
  expanded: boolean
  controls?: string
  onClick: () => void
}

// Иконка открывает свой вид, второе нажатие закрывает его, иконка другого вида ставит свой вид на его место.
export function sideViewTools(
  open: SideView | null,
  onChange: (view: SideView | null) => void,
): SideViewTool[] {
  return SIDE_VIEWS.map((view) => ({
    key: view,
    label: t(VIEWS[view].tool),
    icon: VIEWS[view].icon.map((d) => <path key={d} d={d} />),
    expanded: open === view,
    ...(open === view ? { controls: VIEW_ID } : {}),
    onClick: () => onChange(open === view ? null : view),
  }))
}
