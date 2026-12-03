import { type ReactNode, useId, useState } from 'react'
import type { ChangeItem } from '@/entities/change'
import { t } from '@/shared/i18n'
import { changeDay, cn } from '@/shared/lib'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'

// Столкновение — правка, которая легла в журнал неразобранной: номер, кто и когда её внёс и её элементы с местами на
// карте: before — что видел автор, after — что он хотел, current и change — что на месте сейчас и чья это правка.
export interface Collision {
  n: number
  by: string
  at: string
  state: string
  items: ChangeItem[]
}

// Итог выбора: kept — осталась действующая, пришедшая отклонена; taken — пришедшая встала на её место.
export type CollisionResult = 'kept' | 'taken'

// Значение места словами: у сущности целиком — её имя, у списка — значения через запятую, пустое — прочерк.
export function placeValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—'
  if (Array.isArray(value)) return value.length > 0 ? value.map(placeValue).join(', ') : '—'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object' && 'name' in value && typeof value.name === 'string')
    return value.name
  return JSON.stringify(value) ?? '—'
}

const dayOf = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')

// Кто и когда: правка агента — «Агент», человека — его подпись; время — как записано в журнале, без сдвига поясом.
export function stampWords(by: string, at: string, today: string): string {
  const time = /T(\d{2}:\d{2})/.exec(at)?.[1] ?? ''
  const when = t('pravki.pravki-agenta.when.caption', {
    day: at.slice(0, 10) === today ? 'today' : 'other',
    date: changeDay(at),
    time,
  })
  return `${by === 'агент' ? t('pravki.pravki-agenta.who-agent.caption') : by}, ${when}`
}

interface ChangeCollisionProps {
  collision: Collision
  // Ответ дан: вместо пояснения выбора — его итог, кнопок выбора нет.
  result: CollisionResult | null
  // Выбор, который записывается: его кнопка ждёт, вторую не нажать.
  pending: CollisionResult | null
  onChoose: (result: CollisionResult) => void
}

// Две правки в одном месте: «Было» строкой, без тона — его не выбирают; действующая и пришедшая — карточками одного
// тона, у каждой своя кнопка: выбор равный. Пришедшее значение — мёдом, как «стало» в разборе правок.
export function ChangeCollision({ collision, result, pending, onChoose }: ChangeCollisionProps) {
  const title = useId()
  const [today] = useState(() => dayOf(new Date()))
  const { items } = collision
  const values = (pick: (item: ChangeItem) => unknown) =>
    items.map((item, index) => (
      <span key={`${item.ref}:${item.field ?? ''}:${String(index)}`} className="block">
        {placeValue(pick(item))}
      </span>
    ))
  const stamp = items.find((item) => item.change)?.change

  return (
    <section aria-labelledby={title} className="flex flex-col gap-3 px-4 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={title} className="m-0 text-body-strong">
          {t('karta.stolknovenie-pravok.title.section-title')}
        </h3>
        <span data-tip={t('pravki.pravki-agenta.collision.tooltip')}>
          <Badge
            icon={
              <Icon size="sm">
                <path d="M4 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
                <path d="M16 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" />
                <path d="M11 6h5a2 2 0 0 1 2 2v8" />
                <path d="M14 9l-3 -3l3 -3" />
                <path d="M13 18h-5a2 2 0 0 1 -2 -2v-8" />
                <path d="M10 15l3 3l-3 3" />
              </Icon>
            }
          >
            {collision.state}
          </Badge>
        </span>
      </div>
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-2 m-0">
        <dt
          data-tip={t('karta.stolknovenie-pravok.before.tooltip')}
          className="m-0 text-caption text-secondary"
        >
          {t('karta.stolknovenie-pravok.before.label')}
        </dt>
        <dd className="m-0 text-body text-primary [overflow-wrap:anywhere]">
          {values((item) => item.before)}
        </dd>
      </dl>
      <p role="status" className="m-0 text-body text-secondary">
        {result
          ? t('karta.stolknovenie-pravok.result.status', { result })
          : t('karta.stolknovenie-pravok.choose.hint')}
      </p>
      <Card
        label={t('karta.stolknovenie-pravok.current.label')}
        tip={t('karta.stolknovenie-pravok.current.tooltip')}
        stamp={stamp ? stampWords(stamp.by, stamp.at, today) : null}
        action={t('karta.stolknovenie-pravok.keep-current.action')}
        shown={result === null}
        pending={pending}
        choice="kept"
        onChoose={onChoose}
      >
        {values((item) => item.current)}
      </Card>
      <Card
        label={t('karta.stolknovenie-pravok.incoming.label')}
        tip={t('karta.stolknovenie-pravok.incoming.tooltip')}
        stamp={stampWords(collision.by, collision.at, today)}
        action={t('karta.stolknovenie-pravok.take-incoming.action')}
        shown={result === null}
        pending={pending}
        choice="taken"
        onChoose={onChoose}
      >
        {values((item) => item.after)}
      </Card>
    </section>
  )
}

interface CardProps {
  label: string
  tip: string
  stamp: string | null
  action: string
  shown: boolean
  pending: CollisionResult | null
  choice: CollisionResult
  onChoose: (result: CollisionResult) => void
  children: ReactNode
}

function Card({
  label,
  tip,
  stamp,
  action,
  shown,
  pending,
  choice,
  onChoose,
  children,
}: CardProps) {
  return (
    <fieldset className="flex flex-col items-start gap-1 min-w-0 m-0 p-5 border-0 rounded-control bg-raised">
      {/* Подпись — строкой карточки: без обтекания легенда встала бы на её край. */}
      <legend data-tip={tip} className="float-left w-full p-0 text-caption text-secondary">
        {label}
      </legend>
      <span
        className={cn(
          'text-body text-primary [overflow-wrap:anywhere]',
          choice === 'taken' && 'px-0.5 -mx-0.5 rounded-tag bg-highlight',
        )}
      >
        {children}
      </span>
      {stamp && <span className="mb-1 text-caption text-secondary">{stamp}</span>}
      {shown && (
        <Button
          loading={pending === choice}
          disabled={pending !== null && pending !== choice}
          onClick={() => onChoose(choice)}
        >
          {action}
        </Button>
      )}
    </fieldset>
  )
}
