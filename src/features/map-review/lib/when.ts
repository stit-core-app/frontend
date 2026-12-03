import { t } from '@/shared/i18n'

const DAY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })

// Когда ответили или внесли правку — сегодня словом, раньше — датой, по часам этого устройства; время не разобрать —
// строкой, как пришло.
export function answeredWhen(at: string, now = new Date()): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return at
  return t('pravki.pravki-agenta.when.caption', {
    day: date.toDateString() === now.toDateString() ? 'today' : 'other',
    date: DAY.format(date),
    time: TIME.format(date),
  })
}
