import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createLazyFileRoute, getRouteApi, Link } from '@tanstack/react-router'
import { type MouseEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { projectQueryOptions } from '@/entities/project'
import {
  ArticleBody,
  type Guide,
  type Lesson,
  lessonsOf,
  minutesOf,
  partsOf,
  type SectionId,
  TEST_MAP,
  useLessonProgress,
  withText,
} from '@/entities/xpm-hint'
import { xpmMapQueryOptions } from '@/entities/xpm-map'
import { ApiError } from '@/shared/api'
import { type TextKey, t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { TextLink } from '@/shared/ui/link'

const route = getRouteApi('/_cabinet/learning')

export const Route = createLazyFileRoute('/_cabinet/learning')({ component: LearningPage })

// Фокус пункта — кольцом внутрь: пункты стоят в 4 px друг от друга, и кольцо снаружи легло бы на соседа.
const INSIDE =
  'focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

// Открытая статья — как выбранный раздел левой панели: заливка выбора, полоса тушью и вес.
const TOC_ROW =
  'relative flex flex-col justify-center min-h-row-nav py-1 px-3 rounded-control text-body text-primary no-underline hover:bg-row-hover active:bg-control-active aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:before:absolute aria-[current=page]:before:left-0 aria-[current=page]:before:inset-y-2 aria-[current=page]:before:w-0.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-emphasis'

// Текущий раздел статьи — полоса и вес, без заливки: выбрана одна статья, а раздел лишь показывает место.
const PART_ROW =
  'relative flex items-center min-h-control py-1 px-3 rounded-control text-body text-primary no-underline hover:bg-row-hover active:bg-control-active aria-[current=location]:font-semibold aria-[current=location]:before:absolute aria-[current=location]:before:left-0 aria-[current=location]:before:inset-y-1.5 aria-[current=location]:before:w-0.5 aria-[current=location]:before:rounded-full aria-[current=location]:before:bg-emphasis'

const SECTION_TITLE: Record<Exclude<SectionId, 'start'>, TextKey> = {
  method: 'obuchenie.obuchenie-metodu.method.section-title',
  meeting: 'obuchenie.obuchenie-metodu.meeting.section-title',
  agent: 'obuchenie.obuchenie-metodu.agent.section-title',
  glossary: 'obuchenie.obuchenie-metodu.glossary.section-title',
}

// Поле над разделом, к которому перешли: раздел встаёт под верх окна статьи с воздухом 32.
const PART_MARGIN = 32

// Причина словами — первая фраза ответа сервера, со строчной и без точки: она встаёт в середину сообщения.
function reasonOf(error: Error): string {
  const [first = ''] = (error instanceof ApiError ? (error.detail ?? '') : '')
    .trim()
    .split(/(?<=\.)\s/)
  const text = first.replace(/\.$/, '')
  if (text === '') return t('app.shell.reason-server-error.label')
  return text.charAt(0).toLowerCase() + text.slice(1)
}

// Текущий раздел — тот, чей верх дошёл до верха окна статьи; в самом низу статьи — последний.
function partAt(box: HTMLElement, ids: readonly string[], anchor: (id: string) => string) {
  if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) return ids.at(-1)
  const top = box.getBoundingClientRect().top + PART_MARGIN + 1
  return ids.findLast((id) => {
    const element = document.getElementById(anchor(id))
    return element !== null && element.getBoundingClientRect().top <= top
  })
}

// Прокрутка колонки статьи кабинетом, а не человеком: такую прокрутку текущий раздел не пересчитывает.
function place(box: HTMLElement, top: number): number {
  box.scrollTop = top
  return box.scrollTop
}

interface Intent {
  // Место открытой статьи: прежнее — после перезагрузки и при возврате к прежней статье; иначе — с начала.
  place: 'restore' | 'top'
  // Фокус на названии — когда статью открыли из оглавления или «Дальше».
  focus: boolean
}

interface Pin {
  part: string
  top: number
  current: string | undefined
}

function LearningPage() {
  // В оглавлении — только статьи с текстом: у остальных текста автора ещё нет.
  const guide = withText(route.useLoaderData())
  const lessons = lessonsOf(guide)
  const { panel } = route.useSearch()
  const navigate = route.useNavigate()
  const queryClient = useQueryClient()
  // Тестовая карта — по списку проектов: в установке без встроенного проекта с ней кнопки нет совсем.
  const { data: home } = useQuery(projectQueryOptions(TEST_MAP.project))
  const hasTestMap = home?.maps.some(({ slug }) => slug === TEST_MAP.map) === true
  const title = useId()
  const articleTitle = useId()
  const inArticle = useId()
  const prefix = useId()
  const anchor = (id: string) => `${prefix}-${id}`
  const markDone = useLessonProgress((state) => state.markDone)
  const rememberPlace = useLessonProgress((state) => state.rememberPlace)

  const open = lessons.find(({ id }) => id === panel) ?? lessons[0]
  const parts = open === undefined ? [] : partsOf(open)
  const next = open === undefined ? undefined : lessons[lessons.indexOf(open) + 1]

  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState<Error | null>(null)
  const [current, setCurrent] = useState<string | undefined>()
  const shownCurrent = parts.some(({ id }) => id === current) ? current : parts[0]?.id

  const column = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const intent = useRef<Intent>({ place: 'restore', focus: false })
  const seen = useRef(open?.id)
  const previous = useRef<string | undefined>(undefined)
  const pin = useRef<Pin | null>(null)
  const own = useRef<number | null>(null)
  const pending = useRef<{ lesson: string; top: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const flush = () => {
    window.clearTimeout(timer.current)
    if (pending.current !== null) rememberPlace(pending.current.lesson, pending.current.top)
    pending.current = null
  }
  const openId = open?.id
  // Место статьи пишется, когда прокрутка утихла, и сразу — перед уходом к другой статье.
  const keepPlace = (lesson: string, top: number) => {
    window.clearTimeout(timer.current)
    pending.current = { lesson, top }
    timer.current = window.setTimeout(flush, 200)
  }

  // Ушли с листа — несохранённое место статьи пишется сразу.
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      const last = pending.current
      if (last !== null) useLessonProgress.getState().rememberPlace(last.lesson, last.top)
    },
    [],
  )

  // Открылась статья: место и фокус — по тому, как её открыли. Шрифт догружается позже и переносит строки, поэтому
  // прежнее место возвращается, пока человек ничего не сделал, но не дольше 3 с.
  useLayoutEffect(() => {
    const box = column.current
    if (openId === undefined || box === null) return
    if (seen.current !== openId) {
      previous.current = seen.current
      seen.current = openId
    }
    const { place: want, focus } = intent.current
    intent.current = { place: 'top', focus: false }
    pin.current = null
    const top = want === 'restore' ? (useLessonProgress.getState().places[openId] ?? 0) : 0
    own.current = place(box, top)
    if (focus) heading.current?.focus({ preventScroll: true })
    const content = box.firstElementChild
    if (top === 0 || content === null) return
    let active = true
    const stop = () => {
      active = false
    }
    const observer = new ResizeObserver(() => {
      if (active) own.current = place(box, top)
    })
    observer.observe(content)
    const limit = window.setTimeout(stop, 3000)
    const events = ['wheel', 'keydown', 'pointerdown', 'touchstart'] as const
    for (const type of events) box.addEventListener(type, stop, { passive: true })
    return () => {
      window.clearTimeout(limit)
      observer.disconnect()
      for (const type of events) box.removeEventListener(type, stop)
    }
  }, [openId])

  const openTestMap = async () => {
    setOpening(true)
    try {
      await queryClient.ensureQueryData(xpmMapQueryOptions(TEST_MAP.project, TEST_MAP.map))
      setFailed(null)
      await navigate({ to: '/projects/$project/maps/$map', params: TEST_MAP })
    } catch (error) {
      setFailed(error instanceof Error ? error : new Error(String(error)))
    } finally {
      setOpening(false)
    }
  }

  // Нажали другую статью — она открывается с начала. Нажали открытую ещё раз — снова прежняя, на том месте, где её
  // оставили; прежней нет — открытая остаётся.
  const pickLesson = (lesson: Lesson, event: MouseEvent) => {
    flush()
    if (lesson.id !== open?.id) {
      intent.current = { place: 'top', focus: true }
      return
    }
    event.preventDefault()
    const back = previous.current
    if (back === undefined) return
    intent.current = { place: 'restore', focus: true }
    void navigate({ search: { panel: back } })
  }

  const goNext = () => {
    flush()
    if (open?.section === 'start') markDone(open.id)
    intent.current = { place: 'top', focus: true }
  }

  // Пункт «В этой статье» прокручивает статью к разделу; раздел — текущий, пока статью не прокрутили. Тот же пункт ещё
  // раз, без прокрутки, — прежнее место и прежний раздел.
  const pickPart = (id: string, event: MouseEvent) => {
    event.preventDefault()
    const box = column.current
    const target = document.getElementById(anchor(id))
    if (box === null || target === null) return
    const pinned = pin.current
    if (pinned?.part === id) {
      pin.current = null
      own.current = place(box, pinned.top)
      setCurrent(pinned.current)
      return
    }
    pin.current = { part: id, top: box.scrollTop, current: shownCurrent }
    const offset = target.getBoundingClientRect().top - box.getBoundingClientRect().top
    own.current = place(box, box.scrollTop + offset - PART_MARGIN)
    setCurrent(id)
    target.focus({ preventScroll: true })
  }

  const onScroll = () => {
    const box = column.current
    if (open === undefined || box === null) return
    keepPlace(open.id, box.scrollTop)
    if (own.current !== null && Math.abs(box.scrollTop - own.current) < 1) return
    own.current = null
    pin.current = null
    setCurrent(
      partAt(
        box,
        parts.map(({ id }) => id),
        anchor,
      ),
    )
  }

  return (
    <div className="flex flex-col gap-8 desktop:h-full desktop:min-h-0">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 id={title} className="m-0 text-title-lg">
            {t('obuchenie.obuchenie-metodu.title.title')}
          </h1>
          {hasTestMap && (
            <Button variant="primary" loading={opening} onClick={() => void openTestMap()}>
              {t('obuchenie.obuchenie-metodu.test-map.action')}
            </Button>
          )}
        </div>
        {failed && (
          <Alert tone="error" title={t('app.shell.alert-error.label')} role="alert">
            <p>
              {t('obuchenie.obuchenie-i-baza.test-map-failed.inline-message', {
                reason: reasonOf(failed),
              })}
            </p>
            <div className="mt-3">
              <Button onClick={() => void openTestMap()}>
                {t('obuchenie.obuchenie-i-baza.test-map-retry.action')}
              </Button>
            </div>
          </Alert>
        )}
      </div>
      {open !== undefined && (
        <div className="flex flex-1 gap-8 min-h-0">
          <Toc guide={guide} open={open.id} labelledBy={title} onPick={pickLesson} />
          <div className="flex flex-1 justify-center gap-8 min-w-0 min-h-0">
            {/* Колонка статьи — в порядке Tab: её прокручивают стрелками и клавишами страницы, даже когда ссылок в
                статье нет. */}
            <section
              ref={column}
              tabIndex={0}
              aria-labelledby={articleTitle}
              onScroll={onScroll}
              className={cn(
                'min-w-0 min-h-0 -ml-2 pl-2 pr-4 pb-6 rounded-control overflow-y-auto overscroll-contain [scrollbar-gutter:stable]',
                INSIDE,
              )}
            >
              <article className="flex flex-col gap-8 max-w-reading-max">
                <header className="flex flex-col gap-1">
                  <h2
                    id={articleTitle}
                    ref={heading}
                    tabIndex={-1}
                    className="m-0 text-title-lg outline-none"
                  >
                    {open.title}
                  </h2>
                  {open.minutes !== undefined && (
                    <span className="text-caption text-secondary tabular-nums">
                      {t('obuchenie.obuchenie-metodu.read-time.caption', { minutes: open.minutes })}
                    </span>
                  )}
                </header>
                <ArticleBody blocks={open.body ?? []} anchor={anchor} />
                {next && (
                  <p className="m-0 text-reading">
                    <TextLink
                      to="/learning"
                      search={{ panel: next.id }}
                      data-tip={next.title}
                      onClick={goNext}
                    >
                      {t('obuchenie.obuchenie-metodu.next.link')}
                    </TextLink>
                  </p>
                )}
              </article>
            </section>
            {parts.length > 0 && (
              <nav
                aria-labelledby={inArticle}
                className="hidden wide:flex flex-col gap-3 w-sidebar flex-none min-h-0 px-0.5 overflow-y-auto overscroll-contain"
              >
                <h2 id={inArticle} className="m-0 px-3 text-caption text-secondary">
                  {t('obuchenie.obuchenie-metodu.in-article.section-title')}
                </h2>
                <ul className="flex flex-col gap-1 m-0 p-0 list-none">
                  {parts.map((part) => (
                    <li key={part.id}>
                      <a
                        href={`#${anchor(part.id)}`}
                        aria-current={part.id === shownCurrent ? 'location' : undefined}
                        onClick={(event) => pickPart(part.id, event)}
                        className={cn(PART_ROW, INSIDE)}
                      >
                        {part.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

interface TocProps {
  guide: Guide
  open: string
  labelledBy: string
  onPick: (lesson: Lesson, event: MouseEvent) => void
}

// Оглавление стоит на месте: прокручивается статья, а не помещается оглавление по высоте окна — оно прокручивается в
// своей колонке. «Пройден» — только у статей «Начать», «Пройдено …» считает показанные статьи раздела.
function Toc({ guide, open, labelledBy, onPick }: TocProps) {
  const done = useLessonProgress((state) => state.done)
  return (
    <nav
      aria-labelledby={labelledBy}
      className="flex flex-col gap-8 w-toc flex-none min-h-0 -ml-3 px-0.5 overflow-y-auto overscroll-contain"
    >
      {lessonsBySection(guide).map(({ section, lessons }) => {
        const start = section === 'start'
        return (
          <section key={section} className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2 px-3">
              <h2 className="m-0 text-caption text-secondary">
                {section === 'start'
                  ? t('obuchenie.obuchenie-metodu.start.section-title', {
                      minutes: minutesOf(lessons),
                    })
                  : t(SECTION_TITLE[section])}
              </h2>
              {start && (
                <span className="text-caption text-secondary tabular-nums">
                  {t('obuchenie.obuchenie-metodu.course-progress.caption', {
                    done: lessons.filter(({ id }) => done.includes(id)).length,
                    total: lessons.length,
                  })}
                </span>
              )}
            </div>
            <ul className="flex flex-col gap-1 m-0 p-0 list-none">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    to="/learning"
                    search={{ panel: lesson.id }}
                    aria-current={lesson.id === open ? 'page' : undefined}
                    onClick={(event) => onPick(lesson, event)}
                    className={cn(TOC_ROW, INSIDE)}
                  >
                    {lesson.title}
                    {start && done.includes(lesson.id) && (
                      <span className="text-caption font-normal text-secondary">
                        {t('obuchenie.obuchenie-metodu.lesson-done.badge')}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </nav>
  )
}

function lessonsBySection(guide: Guide): { section: SectionId; lessons: Lesson[] }[] {
  return guide.sections.map(({ id, articles }) => ({
    section: id,
    lessons: articles.map((article) => ({ ...article, section: id })),
  }))
}
