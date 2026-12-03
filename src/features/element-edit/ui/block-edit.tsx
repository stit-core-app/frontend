import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react'
import type { MapElement, XpmMap, XpmNode } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { cn, invariant } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { Select } from '@/shared/ui/select'
import {
  addedId,
  BASES,
  BASIS_WORDS,
  type Barrier,
  BLOCK_FIELDS,
  BLOCK_WORDS,
  type BlockField,
  channelDraft,
  channelOf,
  type Entry,
  feederOf,
  freshEntry,
  ITEM_LIMIT,
  isThing,
  listDraft,
  MARK_WORDS,
  MARKS,
  type Mark,
  markOf,
  replaced,
  textOf,
  withBasis,
  withChannel,
  withMark,
  withRemedies,
  withText,
} from '../lib/block'
import type { ChoiceOption } from '../lib/fields'
import type { MapEdit } from '../model/map-edit'
import { ChannelTags } from './channel-tags'
import { InlineField } from './inline-field'
import { Unfilled } from './unfilled'

type Point = Extract<MapElement, { node: XpmNode }>
type Closed = 'enter' | 'escape' | 'leave'

// Подраздел, который правит агент: в правке он читается на своём месте.
export interface PlainSection {
  key: string
  title: ReactNode
  body: ReactNode
}

interface BlockEditProps {
  edit: MapEdit
  element: Point
  map: XpmMap
  // Подпись подраздела со значком — та же, что у чтения.
  title: (field: BlockField) => ReactNode
  // Таблица решений встаёт после действий, остальное, что правит агент, — после выхода.
  table: PlainSection | null
  rest: readonly PlainSection[]
}

// Блок под точкой на карте, которую правят: подразделы — сразу поля, «+» в заголовке добавляет пункт, пустые
// подразделы — плашками «Не заполнено».
export function BlockEdit({ edit, element, map, title, table, rest }: BlockEditProps) {
  // Подраздел с полем нового пункта; такое поле на блоке одно.
  const [adding, setAdding] = useState<BlockField | null>(null)
  // Подраздел опустел и ушёл в «Не заполнено»: фокус ждёт его плашка.
  const [chip, setChip] = useState<BlockField | null>(null)
  // Новый пункт записан, а карта его ещё не показала: подраздел остаётся на месте, фокус — на его «+».
  const [held, setHeld] = useState<BlockField | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const own = box.current
    invariant(own, 'блок под точкой на месте')
    const off = new AbortController()
    own.addEventListener('focusin', () => setChip(null), { signal: off.signal })
    return () => off.abort()
  }, [])

  const { kind, node } = element
  const write = (field: BlockField, items: readonly unknown[]) =>
    void edit.record(listDraft(edit.map, kind, node.id, field, items))
  const entries = (field: BlockField): readonly Entry[] => node[field] ?? []
  if (held !== null && entries(held).length > 0) setHeld(null)
  const feeder = feederOf(node, map)
  const hint =
    feeder === undefined
      ? null
      : t('karta.blok-pod-tochkoj.in-default.placeholder', { point: feeder.name })
  // Вход с подсказкой выхода предыдущей точки виден и пустым: подсказка и есть его содержимое.
  const kept = (field: BlockField) =>
    entries(field).length > 0 || (field === 'in' && feeder !== undefined)
  const shown = (field: BlockField) => kept(field) || adding === field || held === field
  const plus = (field: BlockField) =>
    box.current?.querySelector<HTMLElement>(`[data-plus="${field}"]`)?.focus()
  // Поле нового пункта закрыли с клавиатуры: подраздел остался — фокус к его «+», ушёл в «Не заполнено» — к плашке.
  const close = (field: BlockField) => (how: Closed) => {
    setAdding(null)
    if (how === 'leave') return
    if (how === 'enter') setHeld(field)
    if (how === 'enter' || kept(field)) plus(field)
    else setChip(field)
  }
  // Подраздел опустел: остался — фокус к «+», ушёл — к плашке, когда она появится.
  const emptied = (field: BlockField) => () => {
    if (field === 'in' && feeder !== undefined) plus(field)
    else setChip(field)
  }
  const channels = (map.channels ?? []).map(({ id, name }) => ({ value: id, label: name }))
  // Новый канал: сначала он у карты, потом — у точки, с id, который дал сервер.
  const create = async (name: string) => {
    const result = await edit.record(channelDraft(edit.map, name))
    const id = result ? addedId(result.items, 'channel') : undefined
    if (id !== undefined) write('channels', [...(node.channels ?? []), id])
  }

  const editable = (field: BlockField) => ({
    key: field,
    title: title(field),
    add: (
      <Plus label={t(BLOCK_WORDS[field].add)} data-plus={field} onClick={() => setAdding(field)} />
    ),
    body:
      field === 'channels' ? (
        <ChannelTags
          channels={map.channels ?? []}
          value={node.channels ?? []}
          focus={adding === field}
          onPick={(ids) => write(field, ids)}
          onCreate={(name) => void create(name)}
          onLeave={(how) => {
            setAdding(null)
            if (how === 'leave') return
            if (kept(field)) plus(field)
            else setChip(field)
          }}
        />
      ) : field === 'barriers' ? (
        <Barriers
          barriers={node.barriers ?? []}
          adding={adding === field}
          onWrite={(items) => write(field, items)}
          onClose={close(field)}
          onEmpty={emptied(field)}
        />
      ) : (
        <Entries
          field={field}
          entries={entries(field)}
          channels={channels}
          hint={field === 'in' ? hint : null}
          adding={adding === field}
          onWrite={(items) => write(field, items)}
          onClose={close(field)}
          onEmpty={emptied(field)}
        />
      ),
  })
  const sections: (PlainSection & { add?: ReactNode })[] = [
    ...(['channels', 'in', 'actions'] as const).filter(shown).map(editable),
    ...(table ? [table] : []),
    ...(['barriers', 'means', 'out'] as const).filter(shown).map(editable),
    ...rest,
  ]
  const empty = BLOCK_FIELDS.filter((field) => !shown(field))

  return (
    <div ref={box} className="flex flex-col">
      {sections.map((section, index) => (
        <section
          key={section.key}
          className={cn('flex flex-col gap-1', index > 0 && 'mt-2 pt-1.5 border-t border-subtle')}
        >
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="flex flex-1 items-center gap-2 m-0 min-h-control text-label text-section-head">
              {section.title}
            </h4>
            {section.add}
          </div>
          <div className="pl-7">{section.body}</div>
        </section>
      ))}
      {empty.length > 0 && (
        <div className={cn(sections.length > 0 && 'mt-2 pt-1.5 border-t border-subtle')}>
          <Unfilled
            items={empty.map((field) => ({ key: field, label: t(BLOCK_WORDS[field].label) }))}
            focus={chip}
            onFill={setAdding}
          />
        </div>
      )}
    </div>
  )
}

interface EntriesProps {
  field: Exclude<BlockField, 'barriers' | 'channels'>
  entries: readonly Entry[]
  // Каналы карты; их нет — выбор канала только у пункта, у которого канал записан.
  channels: readonly ChoiceOption[]
  // Вход не записан — чей выход стоит на входе.
  hint: string | null
  adding: boolean
  onWrite: (items: readonly unknown[]) => void
  onClose: (how: Closed) => void
  onEmpty: () => void
}

function Entries({
  field,
  entries,
  channels,
  hint,
  adding,
  onWrite,
  onClose,
  onEmpty,
}: EntriesProps) {
  const label = t(BLOCK_WORDS[field].label)
  const max = ITEM_LIMIT[field]
  const pick = (at: number) => (entry: unknown) => onWrite(replaced(entries, at, entry))
  // «Действия» идут по порядку, как на карте: номер считают по месту пункта, а не хранят.
  const steps = field === 'actions'
  const List = steps ? 'ol' : 'ul'
  return (
    <div className="flex flex-col gap-1">
      {hint !== null && entries.length === 0 && (
        <p className="m-0 py-1 text-caption text-secondary">{hint}</p>
      )}
      {(entries.length > 0 || adding) && (
        <List className="flex flex-col gap-2 m-0 p-0 list-none">
          {placed(entries).map(({ entry, at }) => (
            <EntryRow
              key={at}
              step={steps ? at + 1 : null}
              label={label}
              text={textOf(entry)}
              max={max}
              onText={(text) => pick(at)(text === '' ? null : withText(entry, text))}
              onRemove={(button) => {
                handOff(button, at, entries.length, onEmpty)
                pick(at)(null)
              }}
            >
              {field === 'means' && (
                <MarkChoice
                  value={markOf(entry)}
                  onPick={(mark) => pick(at)(withMark(entry, mark))}
                />
              )}
              {field !== 'actions' && (channels.length > 0 || channelOf(entry) !== '') && (
                <ChannelChoice
                  value={channelOf(entry)}
                  channels={channels}
                  onPick={(channel) => pick(at)(withChannel(entry, channel))}
                />
              )}
              {isThing(entry) && (
                <span className="text-caption text-secondary">
                  {t('karta.blok-pod-tochkoj.item-thing.caption')}
                </span>
              )}
            </EntryRow>
          ))}
          {adding && (
            <li
              className={
                steps ? 'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-1' : undefined
              }
            >
              {steps && <Step n={entries.length + 1} />}
              <InlineField
                label={label}
                value=""
                limit={limitOf(max)}
                focus
                onCommit={(text) => onWrite([...entries, freshEntry(field, text)])}
                onClose={onClose}
              />
            </li>
          )}
        </List>
      )}
    </div>
  )
}

interface BarriersProps {
  barriers: readonly Barrier[]
  adding: boolean
  onWrite: (items: readonly unknown[]) => void
  onClose: (how: Closed) => void
  onEmpty: () => void
}

function Barriers({ barriers, adding, onWrite, onClose, onEmpty }: BarriersProps) {
  return (
    <ul className="flex flex-col gap-3 m-0 p-0 list-none">
      {placed(barriers).map(({ entry, at }) => (
        <BarrierRow
          key={at}
          barrier={entry}
          onWrite={(next) => onWrite(replaced(barriers, at, next))}
          onRemove={(button) => {
            handOff(button, at, barriers.length, onEmpty)
            onWrite(replaced(barriers, at, null))
          }}
        />
      ))}
      {adding && (
        <li>
          <InlineField
            label={t('karta.blok-pod-tochkoj.barrier-text.label')}
            value=""
            required={t('karta.blok-pod-tochkoj.barrier-text.error')}
            limit={limitOf(ITEM_LIMIT.barriers)}
            focus
            onCommit={(text) => onWrite([...barriers, freshEntry('barriers', text)])}
            onClose={onClose}
          />
        </li>
      )}
    </ul>
  )
}

interface BarrierRowProps {
  barrier: Barrier
  onWrite: (next: unknown) => void
  onRemove: (button: HTMLElement) => void
}

// Барьер: что мешает, основа и средства снятия с пометками.
function BarrierRow({ barrier, onWrite, onRemove }: BarrierRowProps) {
  const [adding, setAdding] = useState(false)
  const plus = useRef<HTMLButtonElement>(null)
  const remedies = barrier.remedies ?? []
  const label = t('karta.blok-pod-tochkoj.remedies.label')
  const basis = t('karta.blok-pod-tochkoj.barrier-basis.label')
  const pick = (at: number) => (entry: unknown) =>
    onWrite(withRemedies(barrier, replaced(remedies, at, entry)))
  return (
    <li className="flex flex-col gap-1">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1">
        <InlineField
          label={t('karta.blok-pod-tochkoj.barrier-text.label')}
          value={barrier.text}
          required={t('karta.blok-pod-tochkoj.barrier-text.error')}
          limit={limitOf(ITEM_LIMIT.barriers)}
          onCommit={(text) => onWrite(withText(barrier, text))}
        />
        <Drop
          kind="barrier"
          label={t('karta.blok-pod-tochkoj.barrier-remove.aria', { barrier: barrier.text })}
          tip={t('karta.blok-pod-tochkoj.barrier-remove.action')}
          onRemove={onRemove}
        />
      </div>
      <div className="relative flex flex-wrap items-center gap-2">
        <span className="text-caption text-secondary">{basis}</span>
        <Select
          look="chip"
          aria-label={basis}
          label={basis}
          options={[
            { value: '', label: t('karta.pravka-karty.not-set.label') },
            ...BASES.map((value) => ({ value, label: t(BASIS_WORDS[value]) })),
          ]}
          value={barrier.basis ?? ''}
          onChange={(next) => {
            if (next !== (barrier.basis ?? '')) onWrite(withBasis(barrier, next))
          }}
        />
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <span className="flex-1 text-caption text-secondary">{label}</span>
        <Plus
          ref={plus}
          label={t('karta.blok-pod-tochkoj.remedy-add.action')}
          onClick={() => setAdding(true)}
        />
      </div>
      {(remedies.length > 0 || adding) && (
        <ul className="flex flex-col gap-2 m-0 p-0 list-none">
          {placed(remedies).map(({ entry, at }) => (
            <EntryRow
              key={at}
              step={null}
              label={label}
              text={textOf(entry)}
              max={ITEM_LIMIT.remedies}
              onText={(text) => pick(at)(text === '' ? null : withText(entry, text))}
              onRemove={(button) => {
                handOff(button, at, remedies.length, () => plus.current?.focus())
                pick(at)(null)
              }}
            >
              <MarkChoice
                value={markOf(entry)}
                onPick={(mark) => pick(at)(withMark(entry, mark))}
              />
            </EntryRow>
          ))}
          {adding && (
            <li>
              <InlineField
                label={label}
                value=""
                limit={limitOf(ITEM_LIMIT.remedies)}
                focus
                onCommit={(text) => onWrite(withRemedies(barrier, [...remedies, text]))}
                onClose={(how) => {
                  setAdding(false)
                  if (how !== 'leave') plus.current?.focus()
                }}
              />
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

interface EntryRowProps {
  // Номер пункта «Действий»; у остальных подразделов номера нет.
  step: number | null
  label: string
  text: string
  max: number
  onText: (text: string) => void
  onRemove: (button: HTMLElement) => void
  // Выборы под текстом: пометка, канал и «вещь».
  children: ReactNode
}

// Пункт подраздела: текст полем, под ним — его выборы, справа — «×». Пустой текст убирает пункт.
function EntryRow({ step, label, text, max, onText, onRemove, children }: EntryRowProps) {
  return (
    <li
      className={cn(
        'grid items-start gap-1',
        step === null ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[auto_minmax(0,1fr)_auto]',
      )}
    >
      {step !== null && <Step n={step} />}
      <div className="flex flex-col gap-1 min-w-0">
        <InlineField label={label} value={text} limit={limitOf(max)} onCommit={onText} />
        <div className="relative flex flex-wrap items-center gap-2 empty:hidden">{children}</div>
      </div>
      <Drop
        kind="item"
        label={t('karta.blok-pod-tochkoj.item-remove.aria', { item: text })}
        tip={t('karta.blok-pod-tochkoj.item-remove.tooltip')}
        onRemove={onRemove}
      />
    </li>
  )
}

// Номер пункта — колонкой слева, на линии текста поля: те же поля и рамка, что у поля. Чтецу порядок даёт сам
// нумерованный список, цифру он не читает.
function Step({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="py-1 border-y border-transparent text-body text-step tabular-nums"
    >
      {`${n}.`}
    </span>
  )
}

function MarkChoice({ value, onPick }: { value: Mark; onPick: (mark: Mark) => void }) {
  const label = t('karta.blok-pod-tochkoj.item-mark.placeholder')
  return (
    <Select
      look="chip"
      aria-label={label}
      label={label}
      options={MARKS.map((mark) => ({ value: mark, label: t(MARK_WORDS[mark]) }))}
      value={value}
      onChange={(next) => {
        if (next !== value) onPick(next)
      }}
    />
  )
}

interface ChannelChoiceProps {
  value: string
  channels: readonly ChoiceOption[]
  onPick: (channel: string) => void
}

function ChannelChoice({ value, channels, onPick }: ChannelChoiceProps) {
  const label = t('karta.blok-pod-tochkoj.item-channel.placeholder')
  return (
    <Select
      look="chip"
      aria-label={label}
      label={label}
      options={[{ value: '', label: t('karta.pravka-karty.not-set.label') }, ...channels]}
      // Канала нет — плашка зовёт его выбрать; канала нет среди каналов карты — его id как есть.
      value={value === '' ? undefined : value}
      placeholder={value === '' ? label : value}
      onChange={(next) => {
        if (next !== value) onPick(next)
      }}
    />
  )
}

interface PlusProps {
  label: string
  ref?: Ref<HTMLButtonElement>
  'data-plus'?: string
  onClick: () => void
}

function Plus({ label, ref, onClick, ...data }: PlusProps) {
  return (
    <IconButton ref={ref} size="sm" label={label} onClick={onClick} {...data}>
      <Icon size="sm">
        <path d="M12 5v14M5 12h14" />
      </Icon>
    </IconButton>
  )
}

interface DropProps {
  kind: 'item' | 'barrier'
  label: string
  tip: string
  onRemove: (button: HTMLElement) => void
}

function Drop({ kind, label, tip, onRemove }: DropProps) {
  return (
    <div className="pt-1">
      <IconButton
        size="sm"
        label={label}
        data-tip={tip}
        data-drop={kind}
        onClick={(event) => onRemove(event.currentTarget)}
      >
        <Icon size="sm">
          <path d="M18 6l-12 12M6 6l12 12" />
        </Icon>
      </IconButton>
    </div>
  )
}

const limitOf = (max: number) => ({
  max,
  error: t('karta.blok-pod-tochkoj.item-limit.error', { max }),
})

// Пункт — его место в списке: поле держит курсор, пока меняется его текст, а «×» следующего пункта встаёт под фокус
// на место убранного.
const placed = <T,>(list: readonly T[]) => list.map((entry, at) => ({ entry, at }))

// Пункт уходит из списка: под фокусом остаётся «×» того, кто встаёт на его место; уходит последний — фокус к «×»
// соседа выше, единственный — туда, куда скажет подраздел.
function handOff(from: HTMLElement, index: number, count: number, empty: () => void) {
  if (index < count - 1) return
  const drops = from
    .closest('ul')
    ?.querySelectorAll<HTMLElement>(`[data-drop="${from.dataset.drop}"]`)
  const above = drops?.[index - 1]
  if (above) above.focus()
  else empty()
}
