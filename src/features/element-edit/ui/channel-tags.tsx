import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { listSteps, OptionSheet, optionId } from '@/shared/ui/listbox'

interface Channel {
  id: string
  name: string
}

interface ChannelTagsProps {
  // Каналы карты.
  channels: readonly Channel[]
  // Каналы точки — id по порядку.
  value: readonly string[]
  // Подраздел открыли «+» или плашкой: курсор сразу в поле.
  focus: boolean
  onPick: (ids: readonly string[]) => void
  // Имени нет среди каналов карты: канал заводится, потом встаёт к точке.
  onCreate: (name: string) => void
  // Из поля ушли; escape — с клавиатуры, фокус ждёт «+» подраздела.
  onLeave: (how: 'escape' | 'leave') => void
}

const lower = (text: string) => text.trim().toLocaleLowerCase('ru')

// Каналы точки плашками и поле, которое добавляет канал карты или заводит новый вводом имени. Пункт под стрелками
// назван в aria-activedescendant, фокус остаётся в поле.
export function ChannelTags({
  channels,
  value,
  focus,
  onPick,
  onCreate,
  onLeave,
}: ChannelTagsProps) {
  const sheet = useId()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<string>()
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  const label = t('karta.blok-pod-tochkoj.channels.label')
  const nameOf = (id: string) => channels.find((channel) => channel.id === id)?.name ?? id
  const left = channels
    .filter((channel) => !value.includes(channel.id))
    .filter((channel) => lower(channel.name).includes(lower(typed)))
    .map((channel) => ({ value: channel.id, label: channel.name }))
  const shown = open && left.length > 0

  const close = () => {
    setOpen(false)
    setActive(undefined)
  }
  const pick = (id: string) => {
    setTyped('')
    close()
    onPick([...value, id])
  }
  // Введённое имя: канал карты с этим именем встаёт к точке, если его там нет; нового имени нет — канал заводится.
  const enter = () => {
    const name = typed.trim()
    if (name === '') return
    const same = channels.find((channel) => lower(channel.name) === lower(name))
    setTyped('')
    close()
    if (same === undefined) onCreate(name)
    else if (!value.includes(same.id)) onPick([...value, same.id])
  }
  // Плашка — её место в списке: «×» следующего канала встаёт под фокус на место убранного; убрали последний — фокус
  // в поле.
  const tags = value.map((id, at) => ({ id, at }))
  const drop = (at: number) => {
    if (at === value.length - 1) field.current?.focus()
    onPick(value.filter((_, index) => index !== at))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowUp' ? listSteps[event.key] : undefined
    if (step) {
      event.preventDefault()
      if (left.length === 0) return
      const at = left.findIndex((option) => option.value === active)
      setOpen(true)
      setActive(left[shown && active !== undefined ? step(at, left.length) : 0]?.value)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (shown && active !== undefined) pick(active)
      else enter()
      return
    }
    if (event.key === 'Backspace' && typed === '' && value.length > 0) {
      event.preventDefault()
      onPick(value.slice(0, -1))
      return
    }
    if (event.key !== 'Escape') return
    // Esc полю: лестница Esc панели его не видит.
    event.preventDefault()
    if (shown) close()
    else if (typed !== '') setTyped('')
    else onLeave('escape')
  }

  return (
    <div className="relative flex flex-wrap items-center gap-1 min-h-control">
      {value.length > 0 && (
        <ul className="flex flex-wrap items-center gap-1 m-0 p-0 list-none">
          {tags.map((tag) => (
            <li
              key={tag.at}
              className="inline-flex items-center gap-0.5 min-h-control-sm pl-2 rounded-tag border border-subtle text-caption text-primary"
            >
              {nameOf(tag.id)}
              <IconButton
                size="sm"
                label={t('karta.blok-pod-tochkoj.item-remove.aria', { item: nameOf(tag.id) })}
                data-tip={t('karta.blok-pod-tochkoj.item-remove.tooltip')}
                onClick={() => drop(tag.at)}
              >
                <Icon size="sm">
                  <path d="M18 6l-12 12M6 6l12 12" />
                </Icon>
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={field}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={sheet}
        aria-activedescendant={shown && active !== undefined ? optionId(sheet, active) : undefined}
        autoComplete="off"
        value={typed}
        placeholder={value.length === 0 ? t('karta.blok-pod-tochkoj.item-channel.placeholder') : ''}
        onChange={(event) => {
          setTyped(event.target.value)
          setOpen(true)
          setActive(undefined)
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          enter()
          close()
          onLeave('leave')
        }}
        className="flex-1 min-w-0 h-control-sm px-1 bg-transparent border-0 text-body text-primary placeholder:text-secondary"
      />
      <OptionSheet
        id={sheet}
        label={label}
        open={shown}
        options={left}
        selected={undefined}
        active={active}
        onChoose={pick}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
