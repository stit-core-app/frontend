import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { commentTime, isOpen, type Thread } from '@/entities/comment'
import { t } from '@/shared/i18n'
import { keyed } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Field } from '@/shared/ui/field'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { Textarea } from '@/shared/ui/textarea'
import { useCommentActions } from '../api/actions'
import type { CommentHome } from '../lib/home'
import { useCommentsUi } from '../model/store'

// «К комментариям» в шапке панели ставит курсор в поле комментария.
export function focusCommentField() {
  const field = document.querySelector<HTMLElement>('[data-comment-field]')
  field?.focus()
  field?.scrollIntoView({ block: 'nearest' })
}

interface ElementCommentsProps {
  project: string
  map: string
  home: CommentHome
  // Ветки элемента в порядке API: сначала открытые, потом решённые.
  threads: readonly Thread[]
  // Элемента на карте нет: в его ветках отвечают и их решают, новую не начинают.
  removed?: boolean
  // Архивный проект или папка только для чтения: ветки только читают.
  readOnly?: boolean
}

const FIELD = 'field'
const TRASH =
  'M4 7l16 0M10 11l0 6M14 11l0 6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3'
const DONE = 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9 12l2 2l4 -4'

// Раздел «Комментарии» панели элемента: ветки — записи по порядку, кто и когда; ответ, «Решить комментарий»,
// «Открыть снова», удаление без окна; внизу — поле нового комментария или ответа.
export function ElementComments({
  project,
  map,
  home,
  threads,
  removed = false,
  readOnly = false,
}: ElementCommentsProps) {
  const actions = useCommentActions(project, map, home.ref)
  const where = `${project}/${map}`
  const failed = useCommentsUi((state) =>
    state.failed?.where === where && state.failed.home === home.ref ? state.failed : null,
  )
  const target = useCommentsUi((state) =>
    state.target?.where === where && state.target.home === home.ref ? state.target.id : null,
  )
  const lost = useCommentsUi((state) => state.lost?.where === where && state.lost.home === home.ref)
  const [text, setText] = useState('')
  const [empty, setEmpty] = useState(false)
  const [replyId, setReplyId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  // Куда встать фокусу, когда ветки перерисуются после записи: на кнопку, которая сменила прежнюю, или в поле.
  const focusNext = useRef<string | null>(null)
  // Текст, который ушёл последним: «Повторить» его записал — поле пустеет.
  const sent = useRef('')
  // Ответ — только в открытую ветку: решили её, пока писали ответ, — поле снова для нового комментария.
  const asking = threads.find((thread) => thread.id === replyId && isOpen(thread)) ?? null

  // Строка списка карты привела к ветке: она прокручена в панели и отмечена.
  useEffect(() => {
    if (target === null) return
    list.current?.querySelector(`[data-thread="${target}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [target])

  useEffect(() => {
    const selector = focusNext.current
    if (selector === null) return
    const node =
      selector === FIELD ? field.current : list.current?.querySelector<HTMLElement>(selector)
    if (!node) return
    focusNext.current = null
    node.focus()
  })

  // Запись ушла — после неё фокус встанет туда; не записали — остаётся, где был.
  const after = (selector: string, write: Promise<boolean>) => {
    focusNext.current = selector
    void write.then((done) => {
      if (!done) focusNext.current = null
    })
  }

  const clear = () => {
    setText('')
    setReplyId(null)
  }

  const send = async () => {
    const value = text.trim()
    if (value === '') {
      setEmpty(true)
      field.current?.focus()
      return
    }
    setBusy(true)
    sent.current = value
    const done = asking
      ? await actions.reply(asking.id, value)
      : await actions.post({ ref: home.ref, text: value })
    setBusy(false)
    if (done) clear()
  }

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Esc в поле ответа снимает ответ, а не закрывает панель: поле снова для нового комментария.
    if (event.key !== 'Escape' || asking === null) return
    event.preventDefault()
    event.stopPropagation()
    setReplyId(null)
  }

  const canWrite = !readOnly && (!removed || asking !== null)

  return (
    <div className="flex flex-col gap-4">
      {/* Возврат удалённой ветки не прошёл — на её месте, пока у элемента не запишут что-то ещё. */}
      {lost && (
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          <p>{t('karta.element.comment-restore-failed.inline-message')}</p>
        </Alert>
      )}
      {threads.length === 0 ? (
        !lost && (
          <p className="m-0 text-body text-secondary">{t('karta.element.no-comments.empty')}</p>
        )
      ) : (
        <ul ref={list} className="flex flex-col gap-3 m-0 p-0 list-none">
          {threads.map((thread) => (
            <ThreadCard
              key={thread.id}
              thread={thread}
              hot={thread.id === target}
              replying={thread.id === replyId}
              readOnly={readOnly}
              onReply={() => {
                setReplyId(thread.id === replyId ? null : thread.id)
                field.current?.focus()
                field.current?.scrollIntoView({ block: 'nearest' })
              }}
              onState={(state) =>
                after(
                  `[data-thread="${thread.id}"] [data-act="${state === 'решён' ? 'reopen' : 'resolve'}"]`,
                  actions.state(thread.id, state),
                )
              }
              onRemove={() => after(FIELD, actions.remove(thread.id))}
            />
          ))}
        </ul>
      )}
      {failed && (
        <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
          <p>{t('karta.kommentarii-elementa.error-action.inline-message')}</p>
          <div>
            <Button
              variant="tertiary"
              onClick={() =>
                void failed.retry().then((done) => {
                  if (done && text.trim() === sent.current) clear()
                })
              }
            >
              {t('karta.kommentarii-elementa.retry.action')}
            </Button>
          </div>
        </Alert>
      )}
      {canWrite && (
        <div className="flex flex-col gap-2">
          {asking && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption text-secondary">
                {t('karta.kommentarii-elementa.reply-to.caption', {
                  author: asking.posts[0].by,
                  time: commentTime(asking.posts[0].at),
                })}
              </span>
              <Button
                variant="tertiary"
                onClick={() => {
                  setReplyId(null)
                  field.current?.focus()
                }}
              >
                {t('karta.kommentarii-elementa.reply-cancel.action')}
              </Button>
            </div>
          )}
          {home.at && !asking && (
            <p className="m-0 text-caption text-secondary">
              {t('karta.kommentarii-elementa.at-sign.caption', {
                sign: home.at.sign,
                point: home.at.point,
                kind: 'link',
              })}
            </p>
          )}
          <Field
            label={t('karta.kommentarii-elementa.text.label')}
            hint={t('karta.kommentarii-elementa.text.hint')}
            error={empty ? t('karta.kommentarii-elementa.text.error') : undefined}
          >
            {(control) => (
              <Textarea
                {...control}
                ref={field}
                data-comment-field=""
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  setEmpty(false)
                }}
                onKeyDown={onKey}
              />
            )}
          </Field>
          <div>
            <Button loading={busy} onClick={() => void send()}>
              {t('karta.kommentarii-elementa.comment.action')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

interface ThreadCardProps {
  thread: Thread
  hot: boolean
  replying: boolean
  readOnly: boolean
  onReply: () => void
  onState: (state: Thread['state']) => void
  onRemove: () => void
}

function ThreadCard({
  thread,
  hot,
  replying,
  readOnly,
  onReply,
  onState,
  onRemove,
}: ThreadCardProps) {
  return (
    <li
      data-thread={thread.id}
      data-hot={hot || undefined}
      className="flex flex-col gap-2 p-3 rounded-control border border-subtle data-hot:border-emphasis"
    >
      <div className="flex items-start gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          {isOpen(thread) ? (
            <Badge>{t('karta.kommentarii-elementa.status-open.caption')}</Badge>
          ) : (
            <span className="inline-flex items-center gap-1 text-caption text-secondary">
              <Icon size="sm">
                <path d={DONE} />
              </Icon>
              {t('karta.kommentarii-elementa.status-done.caption', {
                author: thread.resolved.by,
                time: commentTime(thread.resolved.at),
              })}
            </span>
          )}
          {thread.field && <span className="text-caption text-secondary">{thread.field}</span>}
        </div>
        {!readOnly && (
          <IconButton
            size="sm"
            label={t('karta.kommentarii-elementa.remove.tooltip')}
            data-tip={t('karta.kommentarii-elementa.remove.tooltip')}
            onClick={onRemove}
          >
            <Icon size="sm">
              <path d={TRASH} />
            </Icon>
          </IconButton>
        )}
      </div>
      <ol className="flex flex-col gap-2 m-0 p-0 list-none">
        {keyed(thread.posts, (post) => `${post.at} ${post.by}`).map(({ key, item }) => (
          <li key={key} className="flex flex-col gap-0.5">
            <span className="text-caption text-secondary">
              {item.by}, {commentTime(item.at)}
            </span>
            <p className="m-0 text-body text-primary [overflow-wrap:anywhere] whitespace-pre-wrap">
              {item.text}
            </p>
          </li>
        ))}
      </ol>
      {!readOnly && (
        <div className="flex flex-wrap gap-1">
          {isOpen(thread) ? (
            <>
              <Button variant="tertiary" aria-pressed={replying} onClick={onReply}>
                {t('karta.kommentarii-elementa.reply.action')}
              </Button>
              <Button variant="tertiary" data-act="resolve" onClick={() => onState('решён')}>
                {t('karta.kommentarii-elementa.resolve.action')}
              </Button>
            </>
          ) : (
            <Button variant="tertiary" data-act="reopen" onClick={() => onState('открыт')}>
              {t('karta.kommentarii-elementa.reopen.action')}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}
