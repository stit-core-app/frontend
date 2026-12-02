export type MessageValues = Readonly<Record<string, string | number>>

const PLURAL = new Intl.PluralRules('ru')
const HEAD = /^\s*([\w-]+)\s*(?:,\s*(select|plural)\s*,([\s\S]*))?$/
const CASE = /^\s*(=?[\w-]+)\s*\{/

// Строка реестра текстов с подстановками ICU: {name}, {name, select, …} и {name, plural, …} с «#» — числом.
export function message(template: string, values: MessageValues = {}): string {
  let out = ''
  let at = 0
  for (let open = template.indexOf('{'); open >= 0; open = template.indexOf('{', at)) {
    const close = closing(template, open)
    out += template.slice(at, open) + argument(template.slice(open + 1, close), values)
    at = close + 1
  }
  return out + template.slice(at)
}

function closing(text: string, open: number): number {
  let depth = 0
  for (let at = open; at < text.length; at += 1) {
    if (text[at] === '{') depth += 1
    if (text[at] === '}') depth -= 1
    if (depth === 0) return at
  }
  throw new Error(`Нет закрывающей скобки: ${text}`)
}

function argument(body: string, values: MessageValues): string {
  const [, name = '', kind, rest = ''] = HEAD.exec(body) ?? []
  const value = values[name]
  if (value === undefined) throw new Error(`Нет значения {${name}}`)
  if (!kind) return String(value)
  const cases = branches(rest)
  if (kind === 'select') return message(cases.get(String(value)) ?? need(cases, 'other'), values)
  const count = Number(value)
  const text = cases.get(`=${count}`) ?? cases.get(PLURAL.select(count)) ?? need(cases, 'other')
  return message(text, values).replaceAll('#', String(count))
}

function branches(text: string): Map<string, string> {
  const cases = new Map<string, string>()
  let rest = text
  for (let head = CASE.exec(rest); head; head = CASE.exec(rest)) {
    const open = head[0].length - 1
    const close = closing(rest, open)
    cases.set(head[1] ?? '', rest.slice(open + 1, close))
    rest = rest.slice(close + 1)
  }
  return cases
}

function need(cases: Map<string, string>, key: string): string {
  const text = cases.get(key)
  if (text === undefined) throw new Error(`Нет ветки ${key}`)
  return text
}
