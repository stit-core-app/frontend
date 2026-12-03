import { t } from '@/shared/i18n'
import type { ProjectMap } from '../model/schema'

type MapStatusProps = Pick<ProjectMap, 'status' | 'readOnly'>

// Слово статуса после имени карты в меню карт — только у карты не в обычном состоянии: у черновика слова нет. Доступ
// важнее статуса: закрытую для записи карту не правят, устойчивая она или нет.
export function MapStatus({ status, readOnly }: MapStatusProps) {
  if (!readOnly && status !== 'stable') return null
  return (
    <span className="text-caption text-secondary">
      <span className="sr-only">, </span>
      {t(readOnly ? 'app.shell.map-switch.read-only.status' : 'app.shell.map-switch.stable.status')}
    </span>
  )
}
