// Строки холста из реестра текстов стратегии, по его ключам; {имя} в строке — подстановка.
const REGISTRY = {
  'karta.karta-processa.node-channel.tooltip': 'Канал: {channel}',
  'karta.karta-processa.node-channels.aria': 'Каналы: {channels}',
} as const

export type WordKey = keyof typeof REGISTRY

export function say(key: WordKey, values: Readonly<Record<string, string>>): string {
  return REGISTRY[key].replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole)
}
