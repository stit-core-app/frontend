const MONTHS = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })

// Время правки приходит строкой, как в файле правок; подписи нужен только день — без сдвига часовым поясом.
export function changeDay(at: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(at)
  if (!day) return at
  return MONTHS.format(new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))))
}
