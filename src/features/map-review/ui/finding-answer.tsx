import { useId, useRef, useState } from 'react'
import type { Finding, FindingState } from '@/entities/finding'
import { type TextKey, t } from '@/shared/i18n'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Field } from '@/shared/ui/field'
import { Textarea } from '@/shared/ui/textarea'
import type { AnswerResult } from '../api/findings'
import { answeredWhen } from '../lib/when'

type Choice = Exclude<FindingState, 'открыта'>

interface Draft {
  choice: Choice | null
  why: string
}

const CHOICES: readonly (readonly [Choice, TextKey])[] = [
  ['править', 'karta.otvet-na-nakhodku.answer-fix.label'],
  ['принята', 'karta.otvet-na-nakhodku.answer-accepted.label'],
  ['ложная', 'karta.otvet-na-nakhodku.answer-false.label'],
]

interface FindingAnswerProps {
  finding: Finding
  // Карту только читают — блока нет у того, кто его рисует; здесь — запись ответа.
  onAnswer: (state: FindingState, why: string) => Promise<AnswerResult>
}

// Ответ на находку: «Нужна правка», «Так задумано» или «Находка ложная», у двух последних — причина. Записан — на месте
// «Ответить» встаёт «Отменить» той же ширины: находка снова ждёт ответа, введённое цело.
export function FindingAnswer({ finding, onAnswer }: FindingAnswerProps) {
  // Записанный ответ — из находки; черновик правят, пока она ждёт ответа.
  const answered: Draft | null =
    finding.state === 'открыта' ? null : { choice: finding.state, why: finding.decided?.why ?? '' }
  const [draft, setDraft] = useState<Draft>(answered ?? { choice: null, why: '' })
  const { choice, why } = answered ?? draft
  const [errors, setErrors] = useState({ choice: false, why: false })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<AnswerResult>(null)
  const choiceError = useId()
  const whyField = useRef<HTMLTextAreaElement>(null)
  const group = useId()

  const write = async (state: FindingState) => {
    setBusy(true)
    const result = await onAnswer(state, state === 'открыта' ? '' : draft.why.trim())
    setBusy(false)
    setFailed(result)
    // Снятый ответ возвращается в черновик: выбор и причина целы, их правят и отвечают снова.
    if (result === null && answered) setDraft(answered)
  }

  const send = () => {
    const needWhy =
      (draft.choice === 'принята' || draft.choice === 'ложная') && draft.why.trim() === ''
    setErrors({ choice: draft.choice === null, why: needWhy })
    if (draft.choice === null) {
      document.querySelector<HTMLInputElement>(`input[name="${group}"]`)?.focus()
      return
    }
    if (needWhy) {
      whyField.current?.focus()
      return
    }
    void write(draft.choice)
  }

  return (
    <section className="flex flex-col gap-3">
      {/* Под заголовком панели (h2) у разбора находки других заголовков нет — раздел ответа третьего уровня. */}
      <h3 className="m-0 text-label text-primary">
        {t('karta.otvet-na-nakhodku.title.section-title')}
      </h3>
      <fieldset
        aria-describedby={errors.choice ? choiceError : undefined}
        className="flex flex-col gap-2 m-0 p-0 border-0 min-w-0"
      >
        <legend className="p-0 mb-1 text-caption text-secondary">
          {t('karta.otvet-na-nakhodku.answer-choice.label')}
        </legend>
        {CHOICES.map(([value, label]) => (
          <label key={value} className="inline-flex items-start gap-2 text-body text-primary">
            <input
              type="radio"
              name={group}
              value={value}
              checked={choice === value}
              disabled={answered !== null}
              onChange={() => {
                setDraft({ ...draft, choice: value })
                setErrors((was) => ({ ...was, choice: false }))
              }}
              className="flex-none size-icon-sm mt-0.5 accent-(--color-accent)"
            />
            {t(label)}
          </label>
        ))}
        {errors.choice && (
          <span id={choiceError} role="alert" className="text-caption text-primary">
            {t('karta.otvet-na-nakhodku.answer-choice.error')}
          </span>
        )}
      </fieldset>
      <Field
        label={t('karta.otvet-na-nakhodku.answer-why.label')}
        error={errors.why ? t('karta.otvet-na-nakhodku.answer-why.error') : undefined}
      >
        {(control) => (
          <Textarea
            {...control}
            ref={whyField}
            value={why}
            readOnly={answered !== null}
            onChange={(event) => {
              setDraft({ ...draft, why: event.target.value })
              setErrors((was) => ({ ...was, why: false }))
            }}
          />
        )}
      </Field>
      {failed && (
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          {failed.detail && <p>{failed.detail}</p>}
          <div>
            <Button variant="tertiary" onClick={() => (answered ? void write('открыта') : send())}>
              {t('karta.nakhodki-i-probely.retry.action')}
            </Button>
          </div>
        </Alert>
      )}
      <div className="flex items-center gap-3 min-w-0">
        <Button loading={busy} onClick={() => (answered ? void write('открыта') : send())}>
          {/* Обе подписи в одной клетке: «Отменить» встаёт на место «Ответить» той же ширины. */}
          <span className="grid">
            <span className="col-start-1 row-start-1">
              {t(
                answered
                  ? 'karta.otvet-na-nakhodku.answer-undo.action'
                  : 'karta.otvet-na-nakhodku.answer.action',
              )}
            </span>
            <span aria-hidden="true" className="col-start-1 row-start-1 invisible">
              {t(
                answered
                  ? 'karta.otvet-na-nakhodku.answer.action'
                  : 'karta.otvet-na-nakhodku.answer-undo.action',
              )}
            </span>
          </span>
        </Button>
        <span role="status" className="min-w-0 text-caption text-secondary">
          {finding.decided ? `${finding.decided.by}, ${answeredWhen(finding.decided.at)}` : ''}
        </span>
      </div>
    </section>
  )
}
