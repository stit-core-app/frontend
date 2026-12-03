import type { ReactNode } from 'react'
import { commentTime, isOpen, type MapComments, type Thread } from '@/entities/comment'
import { addressOf, refName, type XpmMap } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { Accordion } from '@/shared/ui/accordion'
import { Icon } from '@/shared/ui/icon'
import { useCommentsUi } from '../model/store'

interface MapCommentsProps {
  project: string
  map: string
  content: XpmMap
  // Ветки карты; пока их нет — список не рисуется.
  comments: MapComments | undefined
  // Строка ведёт в панель элемента — адрес «вид-id».
  onOpen: (address: string) => void
}

const OPEN =
  'M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z'
const DONE = 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M9 12l2 2l4 -4'

// Вид «Комментарии карты»: ветки по ходу карты — знаки, потом дорожки, — разделами «Открытые» и «Решённые»; строка
// открывает панель элемента на этой ветке. Ответ и решение — в панели элемента.
export function MapCommentsView({ project, map, content, comments, onOpen }: MapCommentsProps) {
  if (!comments) return null
  if (comments.threads.length === 0) {
    return (
      <p className="m-0 px-4 text-body text-secondary">
        {t('karta.kommentarii-karty.empty.empty')}
      </p>
    )
  }
  const place = placeOf(content)
  const threads = [...comments.threads].sort((a, b) => place(a.ref) - place(b.ref) || a.id - b.id)
  const open = threads.filter(isOpen)
  const done = threads.filter((thread) => !isOpen(thread))
  const go = (thread: Thread, address: string) => {
    useCommentsUi.setState({
      target: { where: `${project}/${map}`, home: thread.ref, id: thread.id },
    })
    onOpen(address)
  }
  const rows = (list: Thread[]) => (
    <ul className="flex flex-col m-0 p-0 list-none">
      {list.map((thread) => (
        <li key={thread.id}>
          <Row thread={thread} name={refName(content, thread.ref)} onGo={go} />
        </li>
      ))}
    </ul>
  )
  return (
    <div className="flex flex-col">
      <Accordion
        title={t('karta.kommentarii-karty.open.section-title', { count: open.length })}
        icon={<Glyph d={OPEN} />}
        level={3}
      >
        {open.length > 0 ? (
          rows(open)
        ) : (
          <p className="m-0 text-body text-secondary">
            {t('karta.kommentarii-karty.open-empty.empty')}
          </p>
        )}
      </Accordion>
      {done.length > 0 && (
        <Accordion
          title={t('karta.kommentarii-karty.done.section-title', { count: done.length })}
          icon={<Glyph d={DONE} />}
          defaultOpen={false}
          level={3}
        >
          {rows(done)}
        </Accordion>
      )}
    </div>
  )
}

// Место элемента по ходу карты: узлы в порядке карты, за ними дорожки; карта целиком и удалённые — в конце.
function placeOf(content: XpmMap): (ref: string) => number {
  const keys = [
    ...content.nodes.map((node) => `${node.type}:${node.id}`),
    ...content.lanes.map((lane) => `lane:${lane.id}`),
  ]
  return (ref) => {
    const [, kind, id] = /^xpm:([a-z]+):[^/]+\/(.+)$/.exec(ref) ?? []
    const index = keys.indexOf(`${kind}:${id}`)
    return index < 0 ? keys.length : index
  }
}

function Row({
  thread,
  name,
  onGo,
}: {
  thread: Thread
  name: string
  onGo: (thread: Thread, address: string) => void
}) {
  const [first] = thread.posts
  const replies =
    thread.replies > 0
      ? `, ${t('karta.kommentarii-karty.replies.caption', { count: thread.replies })}`
      : ''
  const meta = `${first.by}, ${commentTime(first.at)}${replies}`
  const body: ReactNode = (
    <>
      <span className="flex items-baseline gap-2 min-w-0">
        <span className="flex-1 min-w-0 truncate text-label text-primary">{name}</span>
        {thread.field && (
          <span className="flex-none text-caption text-secondary">{thread.field}</span>
        )}
      </span>
      <span className="text-body text-primary line-clamp-2 [overflow-wrap:anywhere]">
        {first.text}
      </span>
      <span className="text-caption text-secondary">{meta}</span>
    </>
  )
  const address = addressOf(thread.ref)
  if (address === null) return <div className="flex flex-col gap-0.5 px-2 py-2">{body}</div>
  return (
    <button
      type="button"
      onClick={() => onGo(thread, address)}
      className="flex flex-col gap-0.5 w-full px-2 py-2 border-0 rounded-control bg-transparent text-left cursor-pointer hover:bg-control-hover active:bg-control-active"
    >
      {body}
    </button>
  )
}

function Glyph({ d }: { d: string }) {
  return (
    <Icon size="sm">
      <path d={d} />
    </Icon>
  )
}
