import { useEffect, useEffectEvent, useRef } from 'react'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { useSidePanelCover } from '@/shared/ui/side-panel'
import { type ToastItem, useToastFloor, useToasts } from './model'

// Без действия уведомление гаснет само через 6 с (README Toast, «Сколько живёт»).
const LIFETIME = 6000
// От островка до уведомлений — как от островка до строки режима.
const GAP = 8

// Уведомления — у низа листа, по середине видимой части: левее правой панели, над островком карты и строкой режима;
// новое ниже. Слой живёт всегда: чтец слышит каждое новое, не теряя места.
export function Toaster() {
  const items = useToasts((state) => state.items)
  const floor = useToastFloor()
  const cover = useSidePanelCover()
  const lift = floor > 0 ? floor + GAP : 0
  return (
    <ol
      aria-live="polite"
      style={{
        right: `calc(${cover}px + var(--space-md))`,
        bottom: `calc(${lift}px + var(--space-md))`,
      }}
      className="absolute left-4 z-toast flex flex-col items-center gap-2 m-0 p-0 list-none pointer-events-none"
    >
      {items.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </ol>
  )
}

function Toast({ item }: { item: ToastItem }) {
  const sheet = useRef<HTMLLIElement>(null)
  const close = useToasts((state) => state.close)
  const drop = useToasts((state) => state.drop)
  const expire = useEffectEvent(() => close(item.id))
  const gone = useEffectEvent(() => drop(item.id))
  const { action, leaving } = item

  useEffect(() => {
    if (action || leaving) return
    const timer = window.setTimeout(expire, LIFETIME)
    return () => window.clearTimeout(timer)
  }, [action, leaving])

  // Уход — движением; без движения строка убирается сразу.
  useEffect(() => {
    const node = sheet.current
    if (!leaving || !node) return
    if (Number.parseFloat(getComputedStyle(node).transitionDuration) > 0) {
      node.addEventListener('transitionend', () => gone(), { once: true })
    } else gone()
  }, [leaving])

  return (
    <li
      ref={sheet}
      className={cn(
        'pointer-events-auto flex items-center gap-2 w-toast max-w-full py-2 pr-2 pl-4 rounded-sheet border border-subtle bg-raised shadow-overlay text-body text-primary',
        leaving
          ? 'opacity-0 translate-y-[calc(var(--motionScale-translateSmall)*1px)] [transition:opacity_var(--motion-transition-toastExit),translate_var(--motion-transition-toastExit)]'
          : 'starting:opacity-0 starting:translate-y-[calc(var(--motionScale-translateSmall)*1px)] [transition:opacity_var(--motion-transition-toastEnter),translate_var(--motion-transition-toastEnter)]',
      )}
    >
      <span className="flex-1 min-w-0 mr-2">{item.text}</span>
      {action && (
        <Button
          onClick={() => {
            action.run()
            close(item.id)
          }}
        >
          {action.label}
        </Button>
      )}
      <IconButton
        size="sm"
        label={t('app.shell.toast-close.tooltip')}
        data-tip={t('app.shell.toast-close.tooltip')}
        onClick={() => close(item.id)}
      >
        <Icon size="sm">
          <path d="M18 6l-12 12M6 6l12 12" />
        </Icon>
      </IconButton>
    </li>
  )
}
