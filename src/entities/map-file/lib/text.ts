// Строка YAML частями: ключ верхнего уровня выделен подложкой, вложенный — полужирным, комментарий и знаки — тише.
// Внутри блока «|» и «>» ключей нет: его строки идут как есть.
export interface Part {
  kind: 'top' | 'key' | 'quiet' | 'plain'
  text: string
}

export interface YamlLine {
  indent: number
  parts: Part[]
}

const KEY =
  /^((?:- +)*)("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s"'{[#&*!|>%@`-][^:#]*?|-[^\s:#][^:#]*?)(:)(?=\s|$)(.*)$/
const BLOCK = /^\s*[|>][+\-\d]*\s*(#.*)?$/

export function yamlLines(text: string): YamlLine[] {
  const lines = text.split('\n')
  if (lines.at(-1) === '') lines.pop()
  let block = -1
  return lines.map((line) => {
    const indent = line.length - line.trimStart().length
    const rest = line.slice(indent)
    const lead = line.slice(0, indent)
    if (block >= 0 && (rest === '' || indent > block)) return { indent, parts: plain(line) }
    block = -1
    if (rest.startsWith('#')) return { indent, parts: [{ kind: 'quiet', text: line }] }
    const key = KEY.exec(rest)
    if (!key) return { indent, parts: plain(line) }
    const [, dashes = '', name = '', colon = '', value = ''] = key
    if (BLOCK.test(value)) block = indent + dashes.length
    return {
      indent,
      parts: [
        ...plain(lead),
        ...(dashes ? [{ kind: 'quiet', text: dashes } as const] : []),
        { kind: indent === 0 && dashes === '' ? 'top' : 'key', text: name },
        { kind: 'quiet', text: colon },
        ...plain(value),
      ],
    }
  })
}

const plain = (text: string): Part[] => (text ? [{ kind: 'plain', text }] : [])

// Текст карты (Markdown) блоками: заголовки, абзацы, списки и таблицы; комментарий HTML не показывается.
export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

const HEADING = /^(#{1,6})\s+(.*)$/
const ITEM = /^\s*(?:[-*]|\d+\.)\s+(.*)$/
const RULE = /^\s*\|?\s*:?-{3,}/

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim())

export function markdownBlocks(text: string): Block[] {
  const blocks: Block[] = []
  const last = () => blocks.at(-1)
  let open = false
  for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const heading = HEADING.exec(line)
    const item = ITEM.exec(line)
    const tail = last()
    if (line.trim() === '') {
      open = false
    } else if (heading) {
      const [, marks = '', title = ''] = heading
      blocks.push({ kind: 'heading', level: marks.length, text: title })
      open = false
    } else if (item) {
      const [, entry = ''] = item
      if (open && tail?.kind === 'list') tail.items.push(entry)
      else blocks.push({ kind: 'list', items: [entry] })
      open = true
    } else if (line.trim().startsWith('|')) {
      if (open && tail?.kind === 'table') {
        if (!RULE.test(line)) tail.rows.push(cells(line))
      } else blocks.push({ kind: 'table', head: cells(line), rows: [] })
      open = true
    } else if (open && tail?.kind === 'paragraph') {
      tail.text = `${tail.text} ${line.trim()}`
    } else {
      blocks.push({ kind: 'paragraph', text: line.trim() })
      open = true
    }
  }
  return blocks
}
