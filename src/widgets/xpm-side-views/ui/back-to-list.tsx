import { createContext, use } from 'react'
import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'
import { type SideView, VIEWS } from '../config/views'

// Откуда открыли элемент: вид справа, из списка которого его открыли (не из списка — null), и как этот вид открыть.
// Даёт страница карты над панелью элемента: панель — маршрут, вид — состояние страницы.
export interface SideViewReturn {
  from: SideView | null
  open: (view: SideView) => void
}

export const SideViewReturnContext = createContext<SideViewReturn | null>(null)

// «←» над панелью — назад к списку, из которого открыли элемент; открыли не из списка — к view, если он задан.
export function BackToList({ view }: { view?: SideView }) {
  const back = use(SideViewReturnContext)
  const to = back?.from ?? view
  if (!back || !to) return null
  const name = t(VIEWS[to].title)
  return (
    <button
      type="button"
      data-back=""
      aria-label={t('app.shell.back-to-list.aria', { name })}
      onClick={() => back.open(to)}
      className="inline-flex items-center gap-2 self-start max-w-full h-control -ml-1 px-1 border-0 rounded-control bg-transparent text-label text-primary cursor-pointer hover:bg-control-hover active:bg-control-active"
    >
      <Icon size="sm">
        <path d="M5 12l14 0M5 12l6 6M5 12l6 -6" />
      </Icon>
      <span className="min-w-0 truncate">{name}</span>
    </button>
  )
}
