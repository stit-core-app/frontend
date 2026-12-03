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
  count?: number
  expanded: boolean
  controls?: string
  onClick: () => void
}

// Число на иконке вида и имя с ним: «Открытые комментарии: 3». Вида нет в списке — у карты его нет.
export interface SideViewMark {
  label: string
  count: number
}

// Иконка открывает свой вид, второе нажатие закрывает его, иконка другого вида ставит свой вид на его место.
function toolOf(
  view: SideView,
  open: SideView | null,
  onChange: (view: SideView | null) => void,
  mark?: SideViewMark,
) {
  const { tool, tip, keys, icon } = VIEWS[view]
  const made: SideViewTool = {
    key: view,
    label: mark?.label ?? t(tool),
    icon: icon.map((d) => <path key={d} d={d} />),
    expanded: open === view,
    onClick: () => onChange(open === view ? null : view),
  }
  if (tip) made.tip = t(tip)
  if (keys) made.keys = keys
  if (mark) made.count = mark.count
  if (open === view) made.controls = VIEW_ID
  return made
}

// Виды комментариев и «Что разобрать» стоят на островке, только когда страница даёт их числа.
export function sideViewTools(
  open: SideView | null,
  onChange: (view: SideView | null) => void,
  marks: Partial<Record<SideView, SideViewMark>> = {},
): SideViewTool[] {
  return [
    ...SIDE_VIEWS.filter((view) => view in marks || !OWN_DATA.has(view)).map((view) =>
      toolOf(view, open, onChange, marks[view]),
    ),
    { ...toolOf('search', open, onChange), group: 'move' },
  ]
}

// Виды со своими данными: их иконка — только с числами страницы.
const OWN_DATA: ReadonlySet<SideView> = new Set(['comments', 'findings'])
