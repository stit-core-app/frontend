import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  changeProjectState,
  type ProjectSummary,
  projectQueryOptions,
  projectsQueryOptions,
} from '@/entities/project'
import { t } from '@/shared/i18n'
import { showToast } from '@/shared/ui/toast'

export type ArchiveOp = 'archive' | 'unarchive'

interface Failed {
  project: ProjectSummary
  op: ArchiveOp
}

// Архив и возврат проекта. Записал — уведомление: у архива — с «Вернуть из архива», до закрытия; у возврата — без
// действия. Не записал — сбой для сообщения над списком с «Повторить», проект остаётся на своей вкладке.
export function useProjectArchive() {
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Failed | null>(null)

  const run = async (project: ProjectSummary, op: ArchiveOp): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailed(null)
    try {
      await changeProjectState(project.id, op === 'archive' ? 'archived' : 'active')
    } catch {
      setBusy(false)
      setFailed({ project, op })
      return
    }
    await Promise.all([
      client.invalidateQueries({ queryKey: projectsQueryOptions().queryKey }),
      client.invalidateQueries({ queryKey: projectQueryOptions(project.slug).queryKey }),
    ])
    setBusy(false)
    if (op === 'unarchive') {
      showToast(t('proekty.vse-proekty.unarchived.toast', { project: project.name }))
      return
    }
    showToast(t('proekty.vse-proekty.archived.toast', { project: project.name }), {
      label: t('proekty.vse-proekty.archived-return.action'),
      run: () => void run(project, 'unarchive'),
    })
  }

  const retry = () => {
    if (failed) void run(failed.project, failed.op)
  }

  return { run, busy, failed, retry }
}
