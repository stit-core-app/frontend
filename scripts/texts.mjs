// Каталог ru кабинета из реестра текстов strategy: node scripts/texts.mjs [тег] [папка strategy] — по умолчанию тег
// принятого макета и соседний ../strategy (поле strategy-path в docs/stack/service.md). Реестр — таблица
// docs/projects/app/screens/web/texts.md (ключ, роль, текст, …); строки — ICU MessageFormat: подстановка {name},
// plural и select. Каталог — скомпилированный формат Lingui: в сборке без компилятора сообщений ICU работает только
// так. Пишет src/shared/i18n/locales/ru.json; затем `pnpm exec biome format --write` по нему.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const REGISTRY = 'docs/projects/app/screens/web/texts.md'
const TARGET = join(import.meta.dirname, '../src/shared/i18n/locales/ru.json')

// Разбор ICU: текст, {arg}, {arg, plural|select|selectordinal, ключ {…} …}; # внутри plural — число.
function parse(source) {
  let at = 0
  function message(inPlural) {
    const tokens = []
    let text = ''
    const flush = () => {
      if (text) tokens.push(text)
      text = ''
    }
    while (at < source.length) {
      const char = source[at]
      if (char === '}') break
      if (char === '{') {
        flush()
        tokens.push(argument())
      } else if (char === '#' && inPlural) {
        flush()
        tokens.push('#')
        at += 1
      } else {
        text += char
        at += 1
      }
    }
    flush()
    return tokens
  }
  function word() {
    const match = /^\s*([^\s,{}]+)\s*/.exec(source.slice(at))
    if (!match) throw new Error(`ожидалось имя в «${source}» на ${at}`)
    at += match[0].length
    return match[1]
  }
  function expect(char) {
    while (source[at] === ' ') at += 1
    if (source[at] !== char) throw new Error(`ожидалось «${char}» в «${source}» на ${at}`)
    at += 1
  }
  function argument() {
    expect('{')
    const name = word()
    if (source[at] === '}') {
      at += 1
      return [name]
    }
    expect(',')
    const type = word()
    if (!['plural', 'select', 'selectordinal'].includes(type)) {
      throw new Error(`тип «${type}» не поддержан: «${source}»`)
    }
    expect(',')
    const cases = {}
    while (source[at] !== '}') {
      const key = word()
      expect('{')
      cases[key.startsWith('=') ? key.slice(1) : key] = message(type !== 'select')
      expect('}')
      while (source[at] === ' ') at += 1
    }
    at += 1
    if (!('other' in cases)) throw new Error(`нет ветки other: «${source}»`)
    return [name, type, { offset: undefined, ...cases }]
  }
  const tokens = message(false)
  if (at !== source.length) throw new Error(`лишняя «}» в «${source}»`)
  return tokens
}

const tag = process.argv[2] ?? 'app-v0.4.0'
const strategy = resolve(import.meta.dirname, '..', process.argv[3] ?? '../strategy')
const registry = execFileSync('git', ['-C', strategy, 'show', `${tag}:${REGISTRY}`], {
  encoding: 'utf8',
})
const entries = []
for (const line of registry.split('\n')) {
  if (!line.startsWith('| `')) continue
  const cells = line
    .slice(1, -1)
    .split(' | ')
    .map((cell) => cell.trim())
  if (cells.length !== 9) throw new Error(`в строке реестра не 9 ячеек: ${line}`)
  const key = cells[0].replaceAll('`', '')
  const text = cells[2]
  entries.push([key, parse(text)])
}
const keys = new Set(entries.map(([key]) => key))
if (keys.size !== entries.length) throw new Error('в реестре повторяется ключ')

writeFileSync(TARGET, `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`)
console.info(`OK: ключей ${entries.length}, тег ${tag}`)
