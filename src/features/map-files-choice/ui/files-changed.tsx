import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { DescriptionList } from '@/shared/ui/description-list'
import { ConfirmModal } from '@/shared/ui/modal'
import { Skeleton } from '@/shared/ui/skeleton'
import { showToast } from '@/shared/ui/toast'
import {
  type Fingerprint,
  loadFiles,
  loadPlanQueryOptions,
  type OverwritePlan,
  overwriteFiles,
  previewOverwrite,
} from '../api/files'
import { canLoad, diffRows } from '../model/diff'

const KEY = 'karta.versiya-karty'

interface FilesChangedProps {
  // id проекта у API и адрес карты.
  project: string
  map: string
  content: XpmMap
  // Карта только для чтения: разницу видно, выбора нет.
  editable: boolean
  // Файлы и кабинет снова сошлись: страница перечитывает карту, файлы и правки.
  onDone: () => Promise<unknown>
}

// Отказ словами сервера — его первая фраза.
const detailOf = (error: unknown) =>
  error instanceof ApiError && error.detail
    ? error.detail
    : t('app.shell.reason-server-error.label')

// Файлы карты изменили в обход кабинета: разница и выбор — перенести её в кабинет или перезаписать файлы тем, что
// записал кабинет. Оба пути — с подтверждением; без выбора кабинет ничего не перезаписывает.
export function FilesChanged({ project, map, content, editable, onDone }: FilesChangedProps) {
  const plan = useQuery(loadPlanQueryOptions(project, map))
  const titleId = useId()
  // Что спрашивает окно: перенос — с файлами показа, перезапись — с её показом.
  const [asking, setAsking] = useState<
    | { kind: 'pull'; seen: readonly Fingerprint[] }
    | { kind: 'overwrite'; plan: OverwritePlan }
    | null
  >(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<{ pull: true } | { detail: string } | null>(null)

  const pull = async (seen: readonly Fingerprint[]) => {
    setAsking(null)
    setBusy(true)
    setFailed(null)
    try {
      await loadFiles(project, map, seen)
      showToast(t('karta.versiya-i-vygruzka.pulled.toast'))
      await onDone()
    } catch {
      setFailed({ pull: true })
    } finally {
      setBusy(false)
    }
  }

  const askOverwrite = async () => {
    setBusy(true)
    setFailed(null)
    try {
      setAsking({ kind: 'overwrite', plan: await previewOverwrite(project, map) })
    } catch (error) {
      setFailed({ detail: detailOf(error) })
    } finally {
      setBusy(false)
    }
  }

  const overwrite = async (shown: OverwritePlan) => {
    setBusy(true)
    try {
      await overwriteFiles(project, map, shown)
      setAsking(null)
      showToast(t('karta.versiya-i-vygruzka.files-overwritten.toast'))
      await onDone()
    } catch (error) {
      // Диск изменился после показа — показ заново, окно остаётся: человек видит, что перезапишется теперь.
      if (error instanceof ApiError && error.code === 'EXCHANGE_OVERWRITE_PREVIEW_STALE') {
        await askOverwrite()
        return
      }
      setAsking(null)
      setFailed({ detail: detailOf(error) })
    } finally {
      setBusy(false)
    }
  }

  // Файлы показа: подтверждение переноса сервер сверяет с ними.
  const files = plan.data?.files ?? []
  const ask =
    asking === null
      ? null
      : asking.kind === 'pull'
        ? {
            title: t(`${KEY}.pull-confirm.confirm-title`),
            body: [t(`${KEY}.pull-confirm.confirm-body`)],
            confirm: t(`${KEY}.pull-submit.action`),
            cancel: t(`${KEY}.pull-cancel.action`),
            run: () => pull(asking.seen),
          }
        : {
            title: t(`${KEY}.overwrite-confirm.confirm-title`),
            body: [
              t(`${KEY}.overwrite-confirm.confirm-body`),
              t(`${KEY}.overwrite-restore.confirm-body`),
            ],
            confirm: t(`${KEY}.overwrite-submit.action`),
            cancel: t(`${KEY}.overwrite-cancel.action`),
            run: () => overwrite(asking.plan),
          }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 max-w-text-max">
      <Alert tone="info" title={t('app.shell.alert-info.label')} role="status">
        <p>{t(`${KEY}.files-changed.inline-message`)}</p>
      </Alert>
      <h3 id={titleId} className="m-0 text-title">
        {t(`${KEY}.diff.section-title`)}
      </h3>
      {plan.data === undefined ? (
        plan.error ? (
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{detailOf(plan.error)}</p>
          </Alert>
        ) : (
          <Skeleton label={t('karta.versiya-i-vygruzka.loading-refresh.status')} />
        )
      ) : (
        <ul className="flex flex-col gap-3 m-0 p-0 list-none max-h-80 overflow-auto">
          {diffRows(content, plan.data).map(({ key, where, cabinet, strategy }) => (
            <li key={key} className="flex flex-col gap-2 p-3 rounded-control border border-subtle">
              <span className="text-body-strong">{where}</span>
              <DescriptionList
                layout="row"
                items={[
                  { label: t(`${KEY}.in-cabinet.label`), value: cabinet },
                  { label: t(`${KEY}.in-strategy.label`), value: strategy },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
      {editable && plan.data !== undefined && (
        <>
          <p className="m-0 text-secondary">{t(`${KEY}.files-choice.hint`)}</p>
          <div className="flex flex-wrap gap-2">
            {canLoad(plan.data) && (
              <Button loading={busy} onClick={() => setAsking({ kind: 'pull', seen: files })}>
                {t(`${KEY}.pull.action`)}
              </Button>
            )}
            <Button loading={busy} onClick={() => void askOverwrite()}>
              {t(`${KEY}.overwrite.action`)}
            </Button>
          </div>
        </>
      )}
      {failed !== null && (
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          {'pull' in failed ? (
            <>
              <p>{t('karta.versiya-i-vygruzka.pull-failed.inline-message')}</p>
              <div className="mt-3">
                <Button onClick={() => setAsking({ kind: 'pull', seen: files })}>
                  {t('karta.versiya-i-vygruzka.pull-retry.action')}
                </Button>
              </div>
            </>
          ) : (
            <p>{failed.detail}</p>
          )}
        </Alert>
      )}
      <ConfirmModal
        open={ask !== null}
        title={ask?.title ?? ''}
        confirm={ask?.confirm ?? ''}
        onConfirm={() => void ask?.run()}
        cancel={ask?.cancel ?? ''}
        onCancel={() => setAsking(null)}
      >
        {ask?.body.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </ConfirmModal>
    </section>
  )
}
