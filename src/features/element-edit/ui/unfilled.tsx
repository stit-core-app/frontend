import { useEffect, useRef } from 'react'
import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'

interface UnfilledItem<Key extends string> {
  key: Key
  label: string
  // Признак: плашка его включает, а не открывает поле.
  toggle?: boolean
}

interface UnfilledProps<Key extends string> {
  items: readonly UnfilledItem<Key>[]
  // Плашка, которой отдать фокус, когда она появится: её признак выключили или выбор сняли.
  focus?: Key | null
  onFill: (key: Key) => void
}

// «Не заполнено» в конце раздела: пустые поля одной строкой, плашка открывает поле или включает признак.
export function Unfilled<Key extends string>({ items, focus = null, onFill }: UnfilledProps<Key>) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1 py-1">
      <span className="mr-1 text-caption text-secondary">
        {t('karta.podrobnosti-elementa.not-filled.caption')}
      </span>
      {items.map((item) => (
        <FillChip
          key={item.key}
          item={item}
          focus={item.key === focus}
          onFill={() => onFill(item.key)}
        />
      ))}
    </div>
  )
}

interface FillChipProps<Key extends string> {
  item: UnfilledItem<Key>
  focus: boolean
  onFill: () => void
}

function FillChip<Key extends string>({ item, focus, onFill }: FillChipProps<Key>) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  const tip = t(
    item.toggle
      ? 'karta.podrobnosti-elementa.switch-on.tooltip'
      : 'karta.podrobnosti-elementa.fill.tooltip',
    { label: item.label },
  )
  return (
    <button
      ref={ref}
      type="button"
      aria-label={tip}
      data-tip={tip}
      onClick={onFill}
      className="inline-flex items-center gap-0.5 min-h-control-sm pl-1 pr-2 rounded-tag border border-dashed border-transparent bg-transparent text-caption text-primary cursor-pointer transition-colors hover:border-solid hover:border-strong-hover hover:bg-control-hover active:bg-control-active active:transition-none"
    >
      <Icon size="sm" className="text-icon-subtle">
        <path d="M12 5v14M5 12h14" />
      </Icon>
      {item.label}
    </button>
  )
}
