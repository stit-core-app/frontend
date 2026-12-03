import { useQueries, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { type ProjectMap, projectQueryOptions } from '@/entities/project'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { Accordion } from '@/shared/ui/accordion'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Combobox } from '@/shared/ui/combobox'
import { Field } from '@/shared/ui/field'
import { Icon } from '@/shared/ui/icon'
import type { ListboxOption } from '@/shared/ui/listbox'
import { Modal } from '@/shared/ui/modal'
import { RadioGroup } from '@/shared/ui/radio-group'
import { TextInput } from '@/shared/ui/text-input'
import { Textarea } from '@/shared/ui/textarea'
import { createMap } from '../api/create-map'
import {
  type Draft,
  EMPTY,
  type FieldName,
  LIMITS,
  MODALITIES,
  type Modality,
  modalityKey,
  newMapOf,
  OPTIONAL,
  problemsOf,
  relationOf,
} from '../model/form'
import { linkPoint } from '../model/relation'

const MODALITY_LABEL: Readonly<Record<Modality, TextKey>> = {
  'как есть': 'proekty.karty-proekta.modality-as-is.label',
  'как будет': 'proekty.karty-proekta.modality-to-be.label',
  гибрид: 'proekty.karty-proekta.modality-hybrid.label',
}

interface Target {
  id: string
  slug: string
  maps: readonly ProjectMap[]
}

// «Добавить карту» в шапке «Карт проекта». Карту основным путём заводит агент, руками её начинают этим окном.
export function AddMap({ project }: { project: Target }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Icon size="sm">
          <path d="M12 5v14M5 12h14" />
        </Icon>
        {t('proekty.karty-proekta.add.action')}
      </Button>
      <AddMapDialog project={project} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

interface DialogProps {
  project: Target
  open: boolean
  onClose: () => void
}

// Окно новой карты: на виду название и модальность, необязательное — в свёрнутом разделе. Нашла «Добавить» ошибки —
// сводка вверху и фокус на первом поле с ошибкой; не записал кабинет карту — окно остаётся с введённым. Записал — карта
// открывается на холсте, а точку другой карты с ней связывает вторая запись.
function AddMapDialog({ project, open, onClose }: DialogProps) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const formId = useId()
  const form = useRef<HTMLFormElement>(null)
  // Тело и request_id последней попытки: повтор того же тела — тот же ключ, бэкенд отдаст ту же карту.
  const sent = useRef<{ body: string; id: string } | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // Точки для «Пара или точка» — только у правимых карт: черновик, папка открыта для записи.
  const editable = project.maps.filter((map) => map.status === 'draft' && !map.readOnly)
  const contents = useQueries({
    queries: editable.map((map) => ({
      ...xpmMapQueryOptions(project.slug, map.slug),
      enabled: open,
    })),
  })
  const points = editable.flatMap((map, index) =>
    (contents[index]?.data?.content.nodes ?? [])
      .filter((node) => node.type === 'point')
      .map((node) => ({ map: map.slug, mapName: map.name, id: node.id, name: node.name })),
  )
  const relation = relationOf(draft.relation)
  const pairModality =
    relation?.kind === 'pair'
      ? project.maps.find(({ slug }) => slug === relation.map)?.modality
      : undefined
  const problems = problemsOf(draft, pairModality, submitted)
  const ERRORS: Record<FieldName, string> = {
    name: t('proekty.karty-proekta.map-name.error'),
    modality: t('proekty.karty-proekta.modality.error'),
    purpose: t('proekty.karty-proekta.purpose.error', { max: LIMITS.purpose }),
    start: t('proekty.karty-proekta.boundary.error', { max: LIMITS.boundary }),
    end: t('proekty.karty-proekta.boundary.error', { max: LIMITS.boundary }),
    context: t('proekty.karty-proekta.context.error', { max: LIMITS.context }),
    relation: t('proekty.karty-proekta.relation.error'),
  }
  const errorOf = (field: FieldName) => (problems.includes(field) ? ERRORS[field] : undefined)

  // Пары — карты другой модальности, чем выбрана в окне, до выбора — все; выбранная пара остаётся в списке.
  const options: ListboxOption<string>[] = [
    ...project.maps
      .filter(
        (map) =>
          draft.modality === undefined ||
          map.modality !== draft.modality ||
          draft.relation === `pair:${map.slug}`,
      )
      .map((map) => ({
        value: `pair:${map.slug}`,
        label: map.name,
        caption: t('proekty.karty-proekta.modality.caption', {
          modality: modalityKey(map.modality),
        }),
      })),
    ...points.map((point) => ({
      value: `point:${point.map}/${point.id}`,
      label: point.name,
      caption: t('proekty.karty-proekta.relation-point.caption', { map: point.mapName }),
    })),
  ]

  // Фокус — на первое поле с ошибкой, когда «Добавить» её нашла: свёрнутый раздел к этому времени уже раскрыт.
  useEffect(() => {
    if (attempt === 0) return
    const fields = [...(form.current?.querySelectorAll<HTMLElement>('input, textarea') ?? [])]
    fields.find((field) => field.getAttribute('aria-invalid') === 'true')?.focus()
  }, [attempt])

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) =>
    setDraft((old) => ({ ...old, [field]: value }))

  const close = () => {
    setDraft(EMPTY)
    setSubmitted(false)
    setMore(false)
    setFailed(false)
    sent.current = null
    onClose()
  }

  const submit = async () => {
    setSubmitted(true)
    const found = problemsOf(draft, pairModality, true)
    if (found.length > 0 || draft.modality === undefined) {
      if (found.some((field) => OPTIONAL.includes(field))) setMore(true)
      setAttempt((count) => count + 1)
      return
    }
    const body = newMapOf(draft, draft.modality, relation)
    const key = JSON.stringify(body)
    const id = sent.current?.body === key ? sent.current.id : crypto.randomUUID()
    sent.current = { body: key, id }
    setBusy(true)
    setFailed(false)
    try {
      const map = await createMap(project.id, body, id)
      await client.invalidateQueries({
        queryKey: projectQueryOptions(project.slug).queryKey,
        refetchType: 'all',
      })
      close()
      void navigate({ to: '/projects/$project/maps/$map', params: { project: project.slug, map } })
      if (relation?.kind === 'point') {
        const point = points.find((item) => item.map === relation.map && item.id === relation.id)
        void linkPoint(client, project.slug, map, {
          map: relation.map,
          id: relation.id,
          name: point?.name ?? relation.id,
        })
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t('proekty.karty-proekta.add-dialog.title')}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{t('proekty.karty-proekta.cancel.action')}</Button>
          <Button variant="primary" type="submit" form={formId} loading={busy}>
            {t('proekty.karty-proekta.add-submit.action')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="flex flex-col gap-4"
      >
        {submitted && problems.length > 0 && (
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>
              {t('proekty.karty-proekta.error-summary.inline-message', { count: problems.length })}
            </p>
          </Alert>
        )}
        {failed && (
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>{t('proekty.karty-proekta.add-failed.inline-message')}</p>
          </Alert>
        )}
        <Field label={t('proekty.karty-proekta.map-name.label')} error={errorOf('name')}>
          {(control) => (
            <TextInput
              {...control}
              value={draft.name}
              maxLength={LIMITS.name}
              autoComplete="off"
              onChange={(event) => set('name', event.target.value)}
            />
          )}
        </Field>
        <RadioGroup
          legend={t('proekty.karty-proekta.modality.label')}
          options={MODALITIES.map((modality) => ({
            value: modality,
            label: t(MODALITY_LABEL[modality]),
            tip: t('proekty.karty-proekta.modality.tooltip', { modality: modalityKey(modality) }),
          }))}
          value={draft.modality}
          onChange={(modality) => set('modality', modality)}
          error={errorOf('modality')}
        />
        <Accordion
          title={t('proekty.karty-proekta.optional.section-title')}
          open={more}
          onOpenChange={setMore}
          ruled={false}
        >
          <div className="flex flex-col gap-4">
            <Field
              label={t('proekty.karty-proekta.purpose.label')}
              hint={t('proekty.karty-proekta.purpose.hint')}
              error={errorOf('purpose')}
              counter={{ count: draft.purpose.length, max: LIMITS.purpose }}
            >
              {(control) => (
                <Textarea
                  {...control}
                  value={draft.purpose}
                  onChange={(event) => set('purpose', event.target.value)}
                />
              )}
            </Field>
            <div className="grid grid-cols-2 items-start gap-2">
              <Field
                label={t('proekty.karty-proekta.boundary-start.label')}
                error={errorOf('start')}
              >
                {(control) => (
                  <TextInput
                    {...control}
                    value={draft.start}
                    autoComplete="off"
                    onChange={(event) => set('start', event.target.value)}
                  />
                )}
              </Field>
              <Field label={t('proekty.karty-proekta.boundary-end.label')} error={errorOf('end')}>
                {(control) => (
                  <TextInput
                    {...control}
                    value={draft.end}
                    autoComplete="off"
                    onChange={(event) => set('end', event.target.value)}
                  />
                )}
              </Field>
            </div>
            <Field
              label={t('proekty.karty-proekta.context.label')}
              hint={t('proekty.karty-proekta.context.hint')}
              error={errorOf('context')}
            >
              {(control) => (
                <Textarea
                  {...control}
                  value={draft.context}
                  onChange={(event) => set('context', event.target.value)}
                />
              )}
            </Field>
            <Field
              label={t('proekty.karty-proekta.relation.label')}
              hint={t('proekty.karty-proekta.relation.hint')}
              error={errorOf('relation')}
            >
              {(control) => (
                <Combobox
                  {...control}
                  label={t('proekty.karty-proekta.relation.label')}
                  options={options}
                  value={draft.relation}
                  onChange={(value) => set('relation', value)}
                  onClear={() => set('relation', undefined)}
                  empty={t('proekty.karty-proekta.relation-none.empty')}
                />
              )}
            </Field>
          </div>
        </Accordion>
      </form>
    </Modal>
  )
}
