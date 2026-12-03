import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { linkPoint, useUnlinked } from '../model/relation'

// Над холстом новой карты, пока связь точки другой карты с ней не записана: карта есть, точка её ещё не раскрывает.
// Слоем поверх холста, по середине видимой части — левее панели справа: карту оно не сдвигает.
export function RelationRetry({ project, map }: { project: string; map: string }) {
  const unlinked = useUnlinked((state) => state.unlinked)
  const client = useQueryClient()
  const cover = useSidePanelCover()
  const [busy, setBusy] = useState(false)
  if (unlinked === null || unlinked.project !== project || unlinked.map !== map) return null
  const retry = async () => {
    setBusy(true)
    await linkPoint(client, project, map, unlinked.point)
    setBusy(false)
  }
  return (
    <div
      style={{ right: `calc(${cover}px + var(--space-md))` }}
      className="absolute top-4 left-4 z-raised flex justify-center pointer-events-none"
    >
      <div className="w-toast max-w-full pointer-events-auto">
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          <p>
            {t('proekty.karty-proekta.relation-failed.inline-message', {
              point: unlinked.point.name,
            })}
          </p>
          <div className="mt-3">
            <Button loading={busy} onClick={() => void retry()}>
              {t('proekty.karty-proekta.relation-retry.action')}
            </Button>
          </div>
        </Alert>
      </div>
    </div>
  )
}
