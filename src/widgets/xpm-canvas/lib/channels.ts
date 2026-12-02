import type { XpmMap } from '@/entities/xpm-map'

// Канал карты. short и icon — слово и значок плашки из файла слоя: когда они есть, правило ниже их не трогает.
export type Channel = NonNullable<XpmMap['channels']>[number] & {
  short?: string | undefined
  icon?: string | undefined
}

// Значки Tabler, линия 2 на поле 24: шестнадцать общих и свои — почта, курьер, регистратура.
export const CHANNEL_ICONS = {
  phone:
    'M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2',
  chat: 'M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12z',
  telegram: 'M15 10l-4 4l6 6l4 -16l-18 7l4 2l2 6l3 -4',
  whatsapp:
    'M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1',
  meet: 'M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0 -3 -3.85',
  paper:
    'M14 3v4a1 1 0 0 0 1 1h4M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2zM9 13l6 0M9 17l6 0',
  sign: 'M3 17c3.333 -3.333 5 -6 5 -8c0 -3 -1 -3 -2 -3s-2.032 1.085 -2 3c.034 2.048 1.658 4.877 2.5 6c1.5 2 2.5 2.5 3.5 1l2 -3c.333 2.667 1.333 4 3 4c.53 0 2.639 -2 3 -2c.517 0 1.517 .667 3 2',
  table:
    'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14zM3 10h18M10 3v18',
  folder: 'M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2',
  web: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0M3.6 9h16.8M3.6 15h16.8M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18',
  crm: 'M4 6a8 3 0 1 0 16 0a8 3 0 1 0 -16 0M4 6v6a8 3 0 0 0 16 0v-6M4 12v6a8 3 0 0 0 16 0v-6',
  social: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M16 12v1.5a2.5 2.5 0 0 0 5 0v-1.5a9 9 0 1 0 -5.5 8.28',
  ads: 'M18 8a3 3 0 0 1 0 6M10 8v11a1 1 0 0 1 -1 1h-1a1 1 0 0 1 -1 -1v-5M12 8l4.524 -3.77a.9 .9 0 0 1 1.476 .692v12.156a.9 .9 0 0 1 -1.476 .692l-4.524 -3.77h-8a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h8',
  app: 'M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2zM6 8h.01M9 8h.01',
  mobile:
    'M6 5a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-14zM11 4h2M12 17v.01',
  other:
    'M3 19a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M19 7a2 2 0 1 0 0 -4a2 2 0 0 0 0 4zM11 19h5.5a3.5 3.5 0 0 0 0 -7h-8a3.5 3.5 0 0 1 0 -7h4.5',
  mail: 'M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10zM3 7l9 6l9 -6',
  truck:
    'M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M5 17h-2v-11a1 1 0 0 1 1 -1h9v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5',
  door: 'M14 12v.01M3 21h18M6 21v-16a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v16',
} as const

export type ChannelIcon = keyof typeof CHANNEL_ICONS

// Правила по словам «id имя» строчными, первое совпадение решает: «встреч» раньше «звон». У канала общего типа — его слово
// и значок, у остальных (слова нет) — только значок, а слово — первое слово имени. «Лично» — целым словом: «безличный»
// и «личность» каналом встречи не становятся.
const RULES: readonly (readonly [RegExp, string | null, ChannelIcon])[] = [
  [/whatsapp/, 'WhatsApp', 'whatsapp'],
  [/telegram/, 'Telegram', 'telegram'],
  [/(^|[^a-z])max([^a-z]|$)/, 'MAX', 'chat'],
  [/instagram/, 'Instagram', 'social'],
  [/вконтакт|(^|[^a-z])vk([^a-z]|$)/, 'ВКонтакте', 'social'],
  [/авито/, 'Авито', 'ads'],
  [/встреч/, 'Встреча', 'meet'],
  [/(^|[^а-яё])лично([^а-яё]|$)/, null, 'meet'],
  [/звон|телефон|phone|call/, 'Телефон', 'phone'],
  [/подпис/, 'Подпись', 'sign'],
  [/бумаж/, 'Бумаги', 'paper'],
  [/таблиц/, 'Таблицы', 'table'],
  [/диск|папк/, 'Диск', 'folder'],
  [/crm/, 'CRM', 'crm'],
  [/сайт|site|web|веб|интернет/, 'Сайт', 'web'],
  [/соц/, 'Соцсети', 'social'],
  [/реклам/, 'Реклама', 'ads'],
  [/почт|mail|письм/, null, 'mail'],
  [/смс|sms|сообщен|мессендж|чат/, null, 'chat'],
  [/курьер|доставк|courier/, null, 'truck'],
  [/регистратур|офис|касс|стойк|очно|office/, null, 'door'],
  [/приложени|app|мобильн/, null, 'mobile'],
]

// Длиннее — слово обрезается многоточием.
const WORD = 16

const isIcon = (icon: string | undefined): icon is ChannelIcon =>
  icon !== undefined && Object.hasOwn(CHANNEL_ICONS, icon)

// Слово и значок плашки канала.
export function channelChip({ id, name, short, icon }: Channel): {
  word: string
  icon: ChannelIcon
} {
  const text = `${id} ${name}`.toLowerCase()
  const rule = RULES.find(([pattern]) => pattern.test(text))
  const first = name.trim().split(/\s+/)[0] ?? ''
  const cut = first.length > WORD ? `${first.slice(0, WORD - 1)}…` : first
  return {
    word: short || rule?.[1] || cut,
    icon: isIcon(icon) ? icon : (rule?.[2] ?? 'other'),
  }
}

// Канал для подсказки: имя, а с пояснением — «имя — пояснение».
export const channelTitle = ({ name, note }: Channel) => (note ? `${name} — ${note}` : name)

// Каналы точки в порядке её поля channels; канала нет среди каналов карты — его id вместо имени.
export function channelsOf(
  ids: readonly string[] | undefined,
  known: ReadonlyMap<string, Channel>,
): Channel[] {
  return (ids ?? []).map((id) => known.get(id) ?? { id, name: id })
}
