// Мутационный прогон по scripts/mutants.txt (формат блока — шапка файла, правила — rule tests-pipeline § Мутации).
// Мутация вносится в рабочее дерево, тронутый файл форматирует Biome: правка, которая не разбирается, — ошибка
// спецификации, а не убитая мутация. Затем идёт шаг из строки «@» блока, и файл возвращается байт в байт. Шаг
// unit — Vitest без порогов покрытия: мутацию убивает упавший тест, а не счёт строк. Сначала идут тесты, связанные
// с файлами мутации (vitest related), до первого упавшего; без упавшего теста среди них исход решает полный прогон.
// Шаг gate — гейт на гейт (scripts/check-gate.mjs): мутацию скрипта или конфига гейта убивает расхождение с
// expected.json.
//
//   pnpm mutate [<id> …]   все мутации или названные; код 1 — есть выжившие или таймауты
//   pnpm mutate --strict   код 1 ещё и на устаревшем якоре, правке, которая не разбирается, и убитой эквивалентной
//   pnpm mutate:check      шаг гейта: якоря «было» на месте в коде, без прогонов
//
// Код 2 — отказ до прогона: спецификация не разбирается, id нет, шаг красный без мутаций (мерить нечего). Файлы
// дерева правятся на время мутации: dev-сервер и редактор видят правку, обрыв (Ctrl-C, SIGTERM) их возвращает.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const SPEC = 'scripts/mutants.txt'
const BLOCK = /^## (\S+) (\S+) — (.+)$/
// Эти файлы разбирает Biome: правку в них проверяет разбор.
const PARSED = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.jsonc', '.css'])
// Обычный прогон шага — секунды; правка, на которой тест виснет, без срока держала бы прогон вечно.
const TIMEOUT_MS = 5 * 60_000
const bin = (name) => join(ROOT, 'node_modules/.bin', name)
const seconds = (value) => `${value.toFixed(1).replace('.', ',')} с`

const STAGES = {
  // Без --coverage пороги покрытия прогон не роняют: мутацию убивает только упавший тест. Тесты, связанные с
  // файлами мутации, до первого упавшего (--bail) — секунды против полного прогона, где каждый упавший тест ещё
  // ждёт своих сроков. Связь related видит только по импортам, поэтому без упавшего теста среди связанных
  // (зелёный, тестов нет, красный без теста, обрыв) выжившую судит полный прогон.
  unit: async (mutation) => {
    if (mutation) {
      const files = new Set(mutation.groups.map((group) => group.file))
      const related = await vitest(['related', ...files, '--run', '--passWithNoTests', '--bail=1'])
      if (related.tests > 0) return related
    }
    return vitest(['run'])
  },
  gate: async () => {
    const run = await execute(process.execPath, [join(ROOT, 'scripts/check-gate.mjs')])
    return { ...run, failures: run.code === 0 ? [] : gateFailures(run.output) }
  },
}

class SpecError extends Error {}

function parse(text) {
  const mutations = []
  const seen = new Map()
  let current
  text.split('\n').forEach((raw, index) => {
    const where = `${SPEC}:${index + 1}`
    const head = BLOCK.exec(raw)
    if (head) {
      const [, id, kind, title] = head
      if (seen.has(id)) throw new SpecError(`${where}: id ${id} уже занят (${seen.get(id)})`)
      seen.set(id, where)
      current = { id, kind, title, where, stage: undefined, equivalent: undefined, groups: [] }
      mutations.push(current)
      return
    }
    if (raw.startsWith('## ')) {
      throw new SpecError(`${where}: заголовок блока — «## <id> <вид кода> — <что ломает>»`)
    }
    if (raw.startsWith('#') || raw.trim() === '') return
    if (!current) throw new SpecError(`${where}: строка вне блока`)
    if (raw.startsWith('@ ')) current.stage = raw.slice(2).trim()
    else if (raw.startsWith('= ')) current.equivalent = raw.slice(2).trim()
    else if (/^[-+]( |$)/.test(raw)) {
      const group = current.groups.at(-1)
      if (!group) throw new SpecError(`${where}: строка «${raw[0]}» до пути файла`)
      group[raw[0] === '-' ? 'minus' : 'plus'].push(raw.slice(2))
    } else current.groups.push({ file: raw.trim(), minus: [], plus: [] })
  })
  for (const { id, where, stage, groups } of mutations) {
    if (!Object.hasOwn(STAGES, stage ?? '')) {
      throw new SpecError(`${where}: у ${id} нет строки «@ ${Object.keys(STAGES).join(' | ')}»`)
    }
    if (groups.length === 0 || groups.some((group) => group.minus.length === 0)) {
      throw new SpecError(`${where}: у ${id} нет файла или строк «-»`)
    }
  }
  return mutations
}

const squash = (line) => line.trim().replace(/\s+/g, ' ')

function locate(lines, minus) {
  const have = lines.map(squash)
  const want = minus.map(squash)
  const hits = []
  for (let at = 0; at + want.length <= have.length; at += 1) {
    if (want.every((line, offset) => have[at + offset] === line)) hits.push(at)
  }
  return hits
}

// Тексты файлов с внесённой мутацией; группы одного файла ложатся по очереди. problems — почему её не внести.
function mutated(mutation) {
  const texts = new Map()
  const problems = []
  for (const { file, minus, plus } of mutation.groups) {
    const path = join(ROOT, file)
    let text = texts.get(path)
    try {
      text ??= readFileSync(path, 'utf8')
    } catch {
      problems.push(`${file}: файла нет`)
      continue
    }
    const lines = text.split('\n')
    const hits = locate(lines, minus)
    if (hits.length !== 1) {
      problems.push(
        hits.length === 0
          ? `${file}: «было» не найдено`
          : `${file}: «было» — в ${hits.length} местах, якорь не однозначен`,
      )
      continue
    }
    lines.splice(hits[0], minus.length, ...plus)
    texts.set(path, lines.join('\n'))
  }
  return { texts, problems }
}

const saved = new Map()

function apply(mutation) {
  const { texts } = mutated(mutation)
  for (const [path, text] of texts) {
    saved.set(path, readFileSync(path))
    writeFileSync(path, text)
  }
  const parsed = [...texts.keys()].filter((path) => PARSED.has(extname(path)))
  if (parsed.length === 0) return
  const format = spawnSync(
    bin('biome'),
    ['format', '--write', '--no-errors-on-unmatched', '--colors=off', ...parsed],
    { cwd: ROOT, encoding: 'utf8' },
  )
  if (format.status !== 0)
    throw new SpecError(`biome format: ${firstError(format.stdout + format.stderr)}`)
}

function restore() {
  for (const [path, bytes] of saved) writeFileSync(path, bytes)
  saved.clear()
}

let child

function execute(command, args) {
  const started = performance.now()
  return new Promise((done) => {
    const chunks = []
    let late = false
    // Своя группа процессов: таймаут и обрыв снимают шаг со всеми его воркерами.
    child = spawn(command, args, {
      cwd: ROOT,
      detached: true,
      env: { ...process.env, FORCE_COLOR: '0' },
    })
    child.stdout.on('data', (chunk) => chunks.push(chunk))
    child.stderr.on('data', (chunk) => chunks.push(chunk))
    const timer = setTimeout(() => {
      late = true
      stopChild()
    }, TIMEOUT_MS)
    const finish = (code) => {
      clearTimeout(timer)
      child = undefined
      done({
        code: late ? 'timeout' : code,
        output: Buffer.concat(chunks).toString('utf8'),
        took: (performance.now() - started) / 1000,
      })
    }
    child.on('error', (error) => {
      chunks.push(Buffer.from(String(error)))
      finish(-1)
    })
    child.on('close', finish)
  })
}

function stopChild() {
  try {
    if (child) process.kill(-child.pid, 'SIGKILL')
  } catch {
    // Группа уже вышла.
  }
}

// Прогон Vitest с отчётом JSON: failures — что назвать убийцей, tests — сколько среди них упавших тестов.
async function vitest(args) {
  const report = join(ROOT, 'node_modules/.cache/mutate/vitest.json')
  mkdirSync(dirname(report), { recursive: true })
  rmSync(report, { force: true })
  const run = await execute(bin('vitest'), [...args, '--reporter=json', `--outputFile=${report}`])
  if (run.code === 0) return { ...run, failures: [], tests: 0 }
  return { ...run, ...vitestFailures(report, run.output) }
}

function vitestFailures(report, output) {
  let data
  try {
    data = JSON.parse(readFileSync(report, 'utf8'))
  } catch {
    return { failures: [`отчёт Vitest не записан: ${firstError(output)}`], tests: 0 }
  }
  const failures = []
  let tests = 0
  for (const file of data.testResults ?? []) {
    const name = relative(ROOT, file.name)
    const failed = (file.assertionResults ?? []).filter((test) => test.status === 'failed')
    tests += failed.length
    for (const test of failed) failures.push(`${name} › ${test.fullName}`)
    if (failed.length === 0 && file.status === 'failed')
      failures.push(`${name} — файл не загрузился`)
  }
  if (failures.length === 0)
    failures.push(`прогон красный без упавшего теста: ${firstError(output)}`)
  return { failures, tests }
}

function gateFailures(output) {
  const lines = output.split('\n').filter((line) => line.startsWith('  ✗ '))
  return lines.length > 0
    ? lines.map((line) => `check:gate › ${line.slice(4)}`)
    : [`check:gate красный без расхождения: ${firstError(output)}`]
}

// Первым — упавший тест, чей путь ближе всех к правке: он и называет, что сломано.
function nearest(failures, file) {
  const common = (failure) => {
    let length = 0
    while (length < failure.length && failure[length] === file[length]) length += 1
    return length
  }
  return failures.toSorted((left, right) => common(right) - common(left))
}

function firstError(output) {
  const lines = output.split('\n')
  const line =
    lines.find((text) => /[×✖]/.test(text)) ??
    lines.find((text) => /error/i.test(text)) ??
    output.trim()
  return squash(line).slice(0, 200)
}

function interrupt(signal) {
  stopChild()
  restore()
  console.error(`\nпрерван (${signal}): файлы дерева возвращены`)
  process.exit(130)
}

async function main() {
  const args = process.argv.slice(2)
  const flags = args.filter((arg) => arg.startsWith('--'))
  const ids = args.filter((arg) => !arg.startsWith('--'))
  const unknownFlag = flags.find((flag) => flag !== '--check' && flag !== '--strict')
  if (unknownFlag) {
    console.error(`FAIL: флаг ${unknownFlag} — есть --check и --strict`)
    return 2
  }
  const strict = flags.includes('--strict')

  let mutations
  try {
    mutations = parse(readFileSync(join(ROOT, SPEC), 'utf8'))
  } catch (error) {
    console.error(`FAIL: ${error.message}`)
    return 2
  }
  const unknown = ids.filter((id) => !mutations.some((mutation) => mutation.id === id))
  if (unknown.length > 0) {
    console.error(`FAIL: в ${SPEC} нет мутаций ${unknown.join(', ')}`)
    return 2
  }
  const selected =
    ids.length > 0 ? mutations.filter((mutation) => ids.includes(mutation.id)) : mutations
  const stale = new Map()
  for (const mutation of selected) {
    const { problems } = mutated(mutation)
    if (problems.length > 0) stale.set(mutation.id, problems)
  }

  if (flags.includes('--check')) {
    for (const [id, problems] of stale) console.error(`${id}: ${problems.join('; ')}`)
    if (stale.size > 0) {
      console.error(
        `FAIL: якорь устарел у ${stale.size} из ${selected.length} мутаций — блок в ${SPEC} правят тем же коммитом, что код (rule tests-pipeline § Мутации)`,
      )
      return 1
    }
    console.info(`OK: мутаций ${selected.length}, якоря на месте`)
    return 0
  }

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, interrupt)
  process.on('exit', restore)
  const started = performance.now()
  const runnable = selected.filter((mutation) => !stale.has(mutation.id))
  for (const stage of new Set(runnable.map((mutation) => mutation.stage))) {
    const base = await STAGES[stage]()
    if (base.code !== 0) {
      console.error(`FAIL: шаг ${stage} красный без мутаций — мерить нечего:`)
      for (const failure of base.failures) console.error(`  ${failure}`)
      return 2
    }
    console.info(`база: шаг ${stage} зелёный за ${seconds(base.took)}`)
  }

  const outcome = {
    killed: [],
    survived: [],
    equivalent: [],
    wrongEquivalent: [],
    stale: [],
    broken: [],
    timeout: [],
  }
  const width = String(selected.length).length
  for (const [index, mutation] of selected.entries()) {
    const label = `[${String(index + 1).padStart(width)}/${selected.length}] ${mutation.id} ${mutation.kind}`
    if (stale.has(mutation.id)) {
      outcome.stale.push(mutation.id)
      console.info(`${label} — якорь устарел: ${stale.get(mutation.id).join('; ')}`)
      continue
    }
    let run
    try {
      apply(mutation)
      run = await STAGES[mutation.stage](mutation)
    } catch (error) {
      if (!(error instanceof SpecError)) throw error
      outcome.broken.push(mutation.id)
      console.info(`${label} — правка не разбирается: ${error.message}`)
      continue
    } finally {
      restore()
    }
    const [killer = '', ...more] = nearest(run.failures, mutation.groups[0].file)
    const who = `${killer}${more.length > 0 ? ` (+${more.length})` : ''}`
    if (run.code === 'timeout') {
      outcome.timeout.push(mutation.id)
      console.info(`${label} — таймаут ${TIMEOUT_MS / 60_000} мин`)
    } else if (run.code !== 0 && mutation.equivalent) {
      outcome.wrongEquivalent.push(mutation.id)
      console.info(`${label} — убита, а блок говорит «=»: строка неверна — ${who}`)
    } else if (run.code !== 0) {
      outcome.killed.push(mutation.id)
      console.info(`${label} — убита: ${who}`)
    } else if (mutation.equivalent) {
      outcome.equivalent.push(mutation.id)
      console.info(`${label} — выжила, эквивалентная: ${mutation.equivalent}`)
    } else {
      outcome.survived.push(mutation.id)
      console.info(`${label} — ВЫЖИЛА: ${mutation.title}`)
    }
  }

  const took = (performance.now() - started) / 1000
  console.info(
    `\nитог: мутаций ${selected.length} — убито ${outcome.killed.length}, выжило ${outcome.survived.length},` +
      ` эквивалентных ${outcome.equivalent.length}, «=» неверна ${outcome.wrongEquivalent.length},` +
      ` якорь устарел ${outcome.stale.length}, не разбирается ${outcome.broken.length},` +
      ` таймаут ${outcome.timeout.length} · ${seconds(took)}`,
  )
  const named = {
    survived: 'выжили',
    timeout: 'таймаут',
    wrongEquivalent: '«=» неверна',
    stale: 'якорь устарел',
    broken: 'не разбирается',
  }
  for (const [key, title] of Object.entries(named)) {
    if (outcome[key].length > 0) console.info(`${title}: ${outcome[key].join(' ')}`)
  }
  const weak = outcome.survived.length + outcome.timeout.length
  const drift = outcome.wrongEquivalent.length + outcome.stale.length + outcome.broken.length
  return weak > 0 || (strict && drift > 0) ? 1 : 0
}

process.exitCode = await main()
