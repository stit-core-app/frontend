import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'

interface UnfilledProps<Key extends string> {
  items: readonly { key: Key; label: string }[]
  onFill: (key: Key) => void
}

// «Не заполнено» в конце раздела: пустые поля одной строкой, плашка открывает поле.
export function Unfilled<Key extends string>({ items, onFill }: UnfilledProps<Key>) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1 py-1">
      <span className="mr-1 text-caption text-secondary">
        {t('karta.podrobnosti-elementa.not-filled.caption')}
      </span>
      {items.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          aria-label={t('karta.podrobnosti-elementa.fill.tooltip', { label })}
          data-tip={t('karta.podrobnosti-elementa.fill.tooltip', { label })}
          onClick={() => onFill(key)}
          className="inline-flex items-center gap-0.5 min-h-control-sm pl-1 pr-2 rounded-tag border border-dashed border-transparent bg-transparent text-caption text-primary cursor-pointer transition-colors hover:border-solid hover:border-strong-hover hover:bg-control-hover active:bg-control-active active:transition-none"
        >
          <Icon size="sm" className="text-icon-subtle">
            <path d="M12 5v14M5 12h14" />
          </Icon>
          {label}
        </button>
      ))}
    </div>
  )
}
