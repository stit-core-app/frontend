// Гейт на гейт (шаг pnpm check:gate): у каждой проверки гейта — нарушение, которое она обязана поймать, и законная
// форма, которую обязана пропустить. Линтеры судят .gate-fixtures/{src,e2e,configs} конфигами репо, Vitest —
// фикстуры .gate-fixtures/tests конфигом репо, скрипты гейта (gen:check, раннер мутаций) — сценарии на
// мини-проектах во временном каталоге. Найденное сверяется с .gate-fixtures/expected.json до строки: лишнее,
// недостающее и пустая секция — расхождение. Пороги покрытия — не ниже пола, forbidOnly дыма включён. Иначе
// ослабленное правило, выключенная проверка прогона или регресс скрипта гейта прошли бы молча: гейт зелёный, а
// держать нечем. Новое правило гейта приходит с нарушением в фикстуре и строкой expected.json тем же коммитом.
import { spawn } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const fixtures = join(root, '.gate-fixtures')
const expected = JSON.parse(readFileSync(join(fixtures, 'expected.json'), 'utf8'))
const bin = (name) => join(root, 'node_modules/.bin', name)
// Пол порогов покрытия (rule tests-pipeline § Покрытие): храповик опускается только с причиной и не ниже него.
const FLOOR = { statements: 95, branches: 90, functions: 95, lines: 95 }
// Что судят линтеры: код кабинета, дым и конфиг инструмента — те же виды файлов, что в репо.
const TARGETS = ['src', 'e2e', 'configs']

function run(command, args, cwd) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    // Срок: зависший шаг роняет сценарий, а не подвешивает гейт.
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000)
    child.on('error', fail)
    child.on('close', (code) => {
      clearTimeout(timer)
      done({ code, stdout, stderr })
    })
  })
}

// Ненулевой код линтера здесь ожидаем — нарушения найдены; важен разбираемый JSON.
function report(tool, text) {
  const start = text.search(/[[{]/)
  if (start < 0) throw new Error(`${tool}: в выводе нет JSON\n${text}`)
  return JSON.parse(text.slice(start))
}

// Ключ нарушения — «файл  правило». Предупреждение Biome и ESLint роняет гейт, как ошибка (`--error-on-warnings`,
// `--max-warnings 0`), у Steiger — нет: правило, понижённое до warn, у него не поймано.
async function biome() {
  const { stdout } = await run(
    bin('biome'),
    ['check', '--config-path', 'biome.jsonc', '--reporter', 'json', ...TARGETS],
    fixtures,
  )
  return report('biome', stdout)
    .diagnostics.filter((d) => d.severity === 'error' || d.severity === 'warning')
    .map((d) => {
      // Плагины GritQL делят одну категорию: правило называет начало сообщения.
      const rule = d.category === 'plugin' ? `plugin: ${d.message.split(':')[0]}` : d.category
      return `${d.location.path}  ${rule}`
    })
}

async function eslint() {
  const { stdout } = await run(
    bin('eslint'),
    ['--format', 'json', '--config', 'eslint.config.js', ...TARGETS],
    fixtures,
  )
  const files = report('eslint', stdout)
  const fatal = files.flatMap((f) =>
    f.messages.filter((m) => m.fatal).map((m) => `${relative(fixtures, f.filePath)}: ${m.message}`),
  )
  if (fatal.length > 0) throw new Error(`ESLint не разобрал фикстуры:\n  ${fatal.join('\n  ')}`)
  return files.flatMap((f) =>
    f.messages.map((m) => {
      // Директива при noInlineConfig — сообщение без правила.
      const rule = m.ruleId ?? (m.message.includes('noInlineConfig') ? 'noInlineConfig' : m.message)
      return `${relative(fixtures, f.filePath)}  ${rule}`
    }),
  )
}

async function steiger() {
  const { stdout } = await run(bin('steiger'), ['src', '--reporter', 'json'], fixtures)
  return report('steiger', stdout)
    .filter((d) => d.severity === 'error')
    .map((d) => `${relative(fixtures, d.location.path)}  ${d.ruleName}`)
}

// Рецепт rule tests-pipeline § Mocks — фикстура дословно: правило обещает рабочий код.
function recipe() {
  const rule = readFileSync(join(root, '.claude/rules/tests-pipeline.md'), 'utf8')
  const block = /## Mocks в тестах[\s\S]*?```ts\n([\s\S]*?)```/.exec(rule)?.[1]
  const fixture = readFileSync(join(fixtures, 'tests/recipe.test.ts'), 'utf8')
  return block === fixture
    ? 'рецепт rule tests-pipeline — дословно'
    : 'рецепт rule tests-pipeline — разошёлся с правилом'
}

// Vitest — конфигом репо: окружение, setupFiles, allowOnly, requireAssertions и репортёр «тест не идёт».
// Исход — код выхода, строки репортёра, упавшие тесты с первой строкой ошибки и число прошедших.
async function vitest(temp) {
  const json = join(temp, 'vitest.json')
  const { code, stderr } = await run(
    bin('vitest'),
    ['run', '--config', '.gate-fixtures/vitest.config.ts', `--outputFile=${json}`],
    root,
  )
  const lines = [`код ${code}`, recipe()]
  lines.push(...stderr.split('\n').filter((line) => line.startsWith('Тест не идёт: ')))
  const { numPassedTests, testResults } = JSON.parse(readFileSync(json, 'utf8'))
  for (const file of testResults) {
    const name = relative(root, file.name)
    const failed = file.assertionResults.filter((test) => test.status === 'failed')
    for (const test of failed) {
      const title = [...test.ancestorTitles, test.title].join(' > ')
      lines.push(`упал: ${name} › ${title} — ${test.failureMessages[0].split('\n')[0]}`)
    }
    if (file.status === 'failed' && failed.length === 0) {
      lines.push(`не загрузился: ${name} — ${file.message.split('\n')[0]}`)
    }
  }
  lines.push(`прошло ${numPassedTests}`)
  return lines
}

// Мини-проект: скрипт гейта и его входы — копии из репо во временном каталоге, пакеты — ссылками на node_modules
// репо: прогон ничего не пишет в дерево репо, сценарии идут разом.
function project(dir, paths, packages) {
  for (const path of paths) cpSync(join(root, path), join(dir, path), { recursive: true })
  mkdirSync(join(dir, 'node_modules'), { recursive: true })
  for (const name of ['.bin', '.pnpm', ...packages]) {
    symlinkSync(join(root, 'node_modules', name), join(dir, 'node_modules', name))
  }
  return dir
}

async function scenario(name, dir, command, args) {
  const { code, stdout, stderr } = await run(command, args, dir)
  const output = `${stdout}${stderr}`
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    // Длительность прогона от раза к разу другая.
    .map((line) => line.replace(/\d+,\d с/g, 'N с'))
  return [`${name}: код ${code}`, ...output.map((line) => `${name}: ${line}`)]
}

const ROUTE = `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/settings')({ component: () => null })
`
const PAGE_TEST = `it('страница открывается', () => {
  expect(true).toBe(true)
})
`

// gen:check — на копии маршрутов, дерева и worker MSW из репо: свежая генерация совпадает, правка и
// расхождение — отказ с командой, тест рядом со страницей — не маршрут.
async function gen(temp) {
  const tree = 'src/app/router/routeTree.gen.ts'
  const worker = 'public/mockServiceWorker.js'
  const cases = {
    'как в репо': () => undefined,
    'дерево правлено руками': (dir) =>
      writeFileSync(
        join(dir, tree),
        readFileSync(join(dir, tree), 'utf8').replace("path: '/todos'", "path: '/tasks'"),
      ),
    'страница без генерации': (dir) => writeFileSync(join(dir, 'src/pages/settings.tsx'), ROUTE),
    'страница удалена': (dir) => rmSync(join(dir, 'src/pages/profile.tsx')),
    'дерева нет': (dir) => rmSync(join(dir, tree)),
    'worker правлен': (dir) => appendFileSync(join(dir, worker), '\n'),
    'тест рядом со страницей': (dir) =>
      writeFileSync(join(dir, 'src/pages/todos.test.tsx'), PAGE_TEST),
  }
  const runs = Object.entries(cases).map(([name, change], index) => {
    const dir = project(
      join(temp, `gen-${index}`),
      ['scripts/gen-check.mjs', 'tsr.config.json', 'src/pages', tree, worker],
      ['msw'],
    )
    change(dir)
    return scenario(name, dir, process.execPath, ['scripts/gen-check.mjs'])
  })
  return (await Promise.all(runs)).flat()
}

// Раннер мутаций — на мини-проекте .gate-fixtures/mutate со своей спецификацией у каждого сценария: --check
// сверяет якоря и разбор, прогон --strict — убитая, выжившая, эквивалентная, неверная «=», правка, которая не
// разбирается, и устаревший якорь.
async function mutate(temp) {
  const cases = [
    ['якоря на месте', 'valid', '--check'],
    ['якоря разошлись с кодом', 'anchors', '--check'],
    ['id повторяется', 'duplicate', '--check'],
    ['заголовок не по форме', 'header', '--check'],
    ['строка вне блока', 'outside', '--check'],
    ['нет строки @', 'no-stage', '--check'],
    ['нет строк «было»', 'no-minus', '--check'],
    ['прогон', 'run', '--strict'],
  ]
  const runs = cases.map(([name, spec, flag], index) => {
    const dir = project(join(temp, `mutate-${index}`), ['scripts/mutate.mjs'], ['vitest'])
    cpSync(join(fixtures, 'mutate'), dir, {
      recursive: true,
      filter: (path) => !path.includes('/specs'),
    })
    cpSync(join(fixtures, `mutate/specs/${spec}.txt`), join(dir, 'scripts/mutants.txt'))
    return scenario(name, dir, process.execPath, ['scripts/mutate.mjs', flag])
  })
  return (await Promise.all(runs)).flat()
}

async function floors() {
  const load = async (path) => (await import(pathToFileURL(join(root, path)).href)).default
  const thresholds = (await load('vitest.config.ts')).test?.coverage?.thresholds ?? {}
  const problems = Object.entries(FLOOR)
    .filter(([metric, floor]) => !(thresholds[metric] >= floor))
    .map(
      ([metric, floor]) =>
        `vitest.config.ts: порог ${metric} ${thresholds[metric] ?? 'не задан'} ниже пола ${floor}`,
    )
  if ((await load('e2e/playwright.config.ts')).forbidOnly !== true) {
    problems.push(
      'e2e/playwright.config.ts: forbidOnly выключен — test.only молча выключил бы остальной дым',
    )
  }
  return problems
}

function countBy(keys) {
  const map = new Map()
  for (const key of keys) map.set(key, (map.get(key) ?? 0) + 1)
  return map
}

// Строка ожидания с «…» на конце сверяется по началу: дальше — текст инструмента (Vitest), его меняет
// обновление зависимости, а не регресс гейта.
const expectedKey = (line, keys) =>
  keys.find((key) => key.endsWith('…') && line.startsWith(key.slice(0, -1))) ?? line

const LINTERS = ['biome', 'eslint', 'steiger']
const want = {}
for (const tool of LINTERS) {
  want[tool] = (expected[tool] ?? []).flatMap(({ file, rule, count = 1 }) =>
    Array.from({ length: count }, () => `${file}  ${rule}`),
  )
}
for (const section of ['vitest', 'gen', 'mutate']) want[section] = expected[section] ?? []

const temp = mkdtempSync(join(tmpdir(), 'check-gate-'))
let found
let floorProblems
try {
  const [b, e, s, v, g, m, f] = await Promise.all([
    biome(),
    eslint(),
    steiger(),
    vitest(temp),
    gen(temp),
    mutate(temp),
    floors(),
  ])
  found = { biome: b, eslint: e, steiger: s, vitest: v, gen: g, mutate: m }
  floorProblems = f
} finally {
  rmSync(temp, { recursive: true, force: true })
}
for (const section of ['vitest', 'gen', 'mutate']) {
  found[section] = found[section].map((line) => expectedKey(line, want[section]))
}

let problems = floorProblems.length
console.info(
  floorProblems.length === 0
    ? '✓ пол: пороги покрытия не ниже пола, forbidOnly дыма включён'
    : `✗ пол:\n${floorProblems.map((line) => `  ✗ ${line}`).join('\n')}`,
)
for (const section of Object.keys(want)) {
  if (want[section].length === 0) {
    console.error(`✗ ${section}: секция expected.json пуста — гейт на гейт выключен`)
    problems += 1
    continue
  }
  const wanted = countBy(want[section])
  const got = countBy(found[section])
  const lines = []
  for (const [key, count] of wanted) {
    const actual = got.get(key) ?? 0
    if (actual !== count) lines.push(`  ✗ ${key} — ожидалось ${count}, поймано ${actual}`)
  }
  for (const [key, count] of got) {
    if (!wanted.has(key)) lines.push(`  ✗ ${key} — нет в expected.json (×${count})`)
  }
  problems += lines.length
  const noun = LINTERS.includes(section) ? 'нарушений' : 'исходов'
  console.info(
    lines.length === 0
      ? `✓ ${section}: ${noun} ${want[section].length} — ровно ожидаемые`
      : `✗ ${section}:\n${lines.join('\n')}`,
  )
}

if (problems > 0) {
  console.error(`\ncheck:gate: ${problems} расхождений с expected.json — гейт деградировал`)
  process.exit(1)
}
console.info('\ncheck:gate: каждая фикстура поймана ровно ожидаемым')
