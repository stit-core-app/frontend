import { type Channel, channelChip } from './channels'

// Канал пункта по записи в данных — id или имени канала карты. Не нашли — сама запись с большой буквы вместо имени.
export function channelByRef(ref: string, known: ReadonlyMap<string, Channel>): Channel {
  const low = ref.trim().toLowerCase()
  const found =
    known.get(ref) ??
    [...known.values()].find(
      ({ id, name }) => id.toLowerCase() === low || name.toLowerCase() === low,
    )
  return found ?? { id: ref, name: `${ref.charAt(0).toUpperCase()}${ref.slice(1)}` }
}

const VOWEL_END = /[аеёиоуыэюяйь]$/

// Основа имени канала для поиска в тексте: строчными, у слова длиннее четырёх знаков — без последней гласной: «почта»
// находит «по почте», «регистратура» — «в регистратуру».
export function channelStem(name: string): string {
  const word = name.trim().toLowerCase()
  return word.length > 4 && VOWEL_END.test(word) ? word.slice(0, -1) : word
}

export interface ChannelWord {
  stem: string
  channel: Channel
}

// Что ищут в тексте действия: имена каналов карты и короткие слова каналов точки. Основа короче трёх знаков не
// ищется; длинные — раньше: «чат клиники» не становится плашкой «чат».
export function channelWords(all: Iterable<Channel>, own: readonly Channel[]): ChannelWord[] {
  return [
    ...[...all].map((channel) => ({ stem: channelStem(channel.name), channel })),
    ...own.map((channel) => ({ stem: channelStem(channelChip(channel).word), channel })),
  ]
    .filter(({ stem }) => stem.length >= 3)
    .sort((a, b) => b.stem.length - a.stem.length)
}

export interface TextPart {
  text: string
  // Канал — у слова канала: оно плашкой.
  channel: Channel | null
}

const literal = (stem: string) => stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Текст действия кусками: слово канала — с начала слова по основе имени и до конца слова, как оно стоит в тексте.
export function channelParts(text: string, words: readonly ChannelWord[]): TextPart[] {
  if (words.length === 0) return [{ text, channel: null }]
  const stems = words.map(({ stem }) => literal(stem)).join('|')
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${stems})[\\p{L}\\p{N}-]*`, 'giu')
  const parts: TextPart[] = []
  let at = 0
  for (const match of text.matchAll(pattern)) {
    const stem = (match[1] ?? '').toLowerCase()
    if (match.index > at) parts.push({ text: text.slice(at, match.index), channel: null })
    parts.push({
      text: match[0],
      channel: words.find((word) => word.stem === stem)?.channel ?? null,
    })
    at = match.index + match[0].length
  }
  if (at < text.length) parts.push({ text: text.slice(at), channel: null })
  return parts
}
