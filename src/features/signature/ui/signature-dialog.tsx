import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { sessionQueryKey } from '@/entities/session'
import { ApiError } from '@/shared/api'
import { t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Field } from '@/shared/ui/field'
import { Modal } from '@/shared/ui/modal'
import { Skeleton } from '@/shared/ui/skeleton'
import { TextInput } from '@/shared/ui/text-input'
import { type Signature, saveSignature, signatureQueryOptions } from '../api/signature'

const KEY = 'podpis.podpis-zapisej'
// Предел имени учётной записи у бэкенда.
const MAX = 200

interface SignatureDialogProps {
  // first — окно открыто перед первой записью: без подписи правку не записать; other — из меню кабинета.
  reason: 'first' | 'other'
  onClose: () => void
  // Подпись задана перед первой записью: окно закрывает тот, кто его открыл, и записывает правку.
  onSet?: () => void
}

// Причина словами — ответ сервера со строчной и без точки: она встаёт в середину сообщения.
function reasonOf(error: Error): string {
  const text = (error instanceof ApiError ? (error.detail ?? '') : '').trim().replace(/\.$/, '')
  if (text === '') return t('app.shell.reason-server-error.label')
  return text.charAt(0).toLowerCase() + text.slice(1)
}

// Окно «Задать подпись»: подписью отмечены правки, комментарии, метки, подтверждения и ответы. Окно открывают пункт
// меню кабинета и отказ записи без подписи; введённое в поле не пропадает, пока окно открыто.
export function SignatureDialog({ reason, onClose, onSet }: SignatureDialogProps) {
  const client = useQueryClient()
  const signature = useQuery(signatureQueryOptions)
  // Введённое; пока поле не трогали — подпись, заданная раньше.
  const [draft, setDraft] = useState<string | null>(null)
  const [empty, setEmpty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState(false)
  const value = draft ?? signature.data?.name ?? ''

  const submit = async (current: Signature) => {
    const name = value.trim()
    setEmpty(name === '')
    if (name === '') return
    setSaving(true)
    setFailed(false)
    try {
      client.setQueryData(signatureQueryOptions.queryKey, await saveSignature(current, name))
      void client.invalidateQueries({ queryKey: sessionQueryKey })
      if (reason === 'first') {
        onSet?.()
        return
      }
      setDraft(null)
      setDone(true)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const current = signature.data
  return (
    <Modal
      open
      title={t('app.shell.signature-dialog.title')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t('app.shell.signature-dialog-close.action')}</Button>
          {current !== undefined && (
            <Button variant="primary" loading={saving} onClick={() => void submit(current)}>
              {t('app.shell.signature-dialog-submit.action')}
            </Button>
          )}
        </>
      }
    >
      {current === undefined ? (
        signature.error ? (
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{t(`${KEY}.error-load.inline-message`, { reason: reasonOf(signature.error) })}</p>
            <div className="mt-3">
              <Button variant="tertiary" onClick={() => void signature.refetch()}>
                {t(`${KEY}.retry.action`)}
              </Button>
            </div>
          </Alert>
        ) : (
          <Skeleton label={t(`${KEY}.loading-initial.status`)} />
        )
      ) : (
        <div className="flex flex-col gap-4">
          {failed ? (
            <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
              <p>{t(`${KEY}.error-action.inline-message`)}</p>
            </Alert>
          ) : (
            !done && <p className="m-0">{t(`${KEY}.why.body`, { reason })}</p>
          )}
          <Field
            label={t(`${KEY}.name.label`)}
            hint={t(`${KEY}.name.hint`)}
            error={empty ? t(`${KEY}.name.error`) : undefined}
          >
            {(control) => (
              <TextInput
                {...control}
                value={value}
                maxLength={MAX}
                autoComplete="off"
                onChange={(event) => {
                  setDraft(event.target.value)
                  setEmpty(false)
                  setDone(false)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void submit(current)
                }}
              />
            )}
          </Field>
          {done && (
            <p role="status" className="m-0 text-secondary">
              {t(`${KEY}.set.status`)}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
