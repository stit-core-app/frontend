import { useQuery } from '@tanstack/react-query'
import { t } from '@/shared/i18n'
import { mapFilesQueryOptions } from '../api/queries'
import { writtenTime } from '../lib/describe'

interface FilesWrittenStatusProps {
  // id проекта у API и папка карты.
  project: string
  map: string
}

// Строка записи для шапки на листе файлов — на том же месте, что и у карты: когда кабинет последний раз записал файлы
// карты в стратегию. Записи не было или лист не открылся — строки нет.
export function FilesWrittenStatus({ project, map }: FilesWrittenStatusProps) {
  const { data } = useQuery(mapFilesQueryOptions(project, map))
  const time = data?.written_at === undefined ? undefined : writtenTime(data.written_at)
  if (time === undefined) return null
  return (
    <span role="status" className="text-secondary">
      {t('fajly.fajly-karty.files-written.status', { time })}
    </span>
  )
}
