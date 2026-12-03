import type { ReactNode } from 'react'
import { t } from '@/shared/i18n'
import { SIDE_VIEWS, type SideView, VIEW_ID, VIEWS } from '../config/views'

// Кнопка вида — по форме инструмента островка полотна: страница отдаёт кнопки островку.
export interface SideViewTool {
  key: string
  label: string
  tip?: string
  keys?: string
  // «Движение по карте»: такая кнопка встаёт первой в его группе, остальные — в «Сведениях».
  group?: 'move'
  icon: ReactNode
  expanded: boolean
  controls?: string
  onClick: () => void
}

// Иконка открывает свой вид, второе нажатие закрывает его, иконка другого вида ставит свой вид на его место.
function toolOf(view: SideView, open: SideView | null, onChange: (view: SideView | null) => void) {
  const { tool, tip, keys, icon } = VIEWS[view]
  const made: SideViewTool = {
    key: view,
    label: t(tool),
    icon: icon.map((d) => <path key={d} d={d} />),
    expanded: open === view,
    onClick: () => onChange(open === view ? null : view),
  }
  if (tip) made.tip = t(tip)
  if (keys) made.keys = keys
  if (open === view) made.controls = VIEW_ID
  return made
}

export function sideViewTools(
  open: SideView | null,
  onChange: (view: SideView | null) => void,
): SideViewTool[] {
  return [
    ...SIDE_VIEWS.map((view) => toolOf(view, open, onChange)),
    { ...toolOf('search', open, onChange), group: 'move' },
  ]
}
