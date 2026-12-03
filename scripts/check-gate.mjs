// Гейт на гейт (шаг pnpm check:gate): у каждой проверки гейта — нарушение, которое она обязана поймать, и законная
// форма, которую обязана пропустить. Линтеры судят .gate-fixtures/{src,e2e,configs} конфигами репо вместе с выбором
// файлов (у каждого вида файла — своя находка), TypeScript — .gate-fixtures/types контурами кабинета и тестов,
// Vitest — фикстуры .gate-fixtures/tests конфигом репо, скрипты гейта (gen:check, раннер мутаций, валидатор планов) —
// сценарии на мини-проектах и мини-репо, pre-push — настоящий git push через lefthook в локальный remote, commitlint —
// сообщениями по его правилам, .gitignore — по файлам секретов и локальным конфигам хуков, guard-хук сессии —
// обходами и обычной работой из guard.json. Найденное сверяется с .gate-fixtures/expected.json до строки: лишнее,
// недостающее и пустая секция — расхождение. Пороги и объём покрытия, пути вне выбора линтеров, forbidOnly дыма,
// состав и флаги шагов package.json, pre-commit и commit-msg lefthook.yml — по конфигу. Иначе ослабленное правило,
// выключенная проверка прогона или регресс скрипта гейта прошли бы молча: гейт зелёный, а держать нечем. Новое
// правило гейта приходит с нарушением в фикстуре и строкой expected.json тем же коммитом.
import { spawn, spawnSync } from 'node:child_process'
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
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '..')
const fixtures = join(root, '.gate-fixtures')
const expected = JSON.parse(readFileSync(join(fixtures, 'expected.json'), 'utf8'))
const bin = (name) => join(root, 'node_modules/.bin', name)
// Пол порогов покрытия (rule tests-pipeline § Покрытие): храповик опускается только с причиной и не ниже него.
const FLOOR = { statements: 95, branches: 90, functions: 95, lines: 95 }
// Из объёма покрытия — только поштучные исключения того же раздела rule, каждое с причиной в vitest.config.ts.
const UNCOVERED = ['src/app/router/routeTree.gen.ts', 'src/app/main.tsx', 'src/**/testing/**']
// Виды файлов кода: их судят ESLint и покрытие, Biome — ещё JSON и CSS.
const CODE = ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs']
const BIOME = [...CODE, 'json', 'jsonc', 'css']
// Что судят линтеры: код кабинета, дым и конфиг инструмента — те же виды файлов, что в репо.
const TARGETS = ['src', 'e2e', 'configs']
// Вне выбора линтеров — сборка, отчёты, пакеты, сгенерированное (дерево маршрутов, worker MSW, config.js образа) и
// фикстуры: их судит этот скрипт своим конфигом.
const UNLINTED = {
  biome: [
    '!**/dist',
    '!**/coverage',
    '!**/node_modules',
    '!**/routeTree.gen.ts',
    '!**/public/mockServiceWorker.js',
    '!**/public/config.js',
    '!**/.gate-fixtures',
  ],
  eslint: [
    'dist',
    'coverage',
    'node_modules',
    'src/app/router/routeTree.gen.ts',
    'public/mockServiceWorker.js',
    'public/config.js',
    '.gate-fixtures',
  ],
}

function run(command, args, cwd, { env = process.env, input } = {}) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...env, FORCE_COLOR: '0' },
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    })
    child.stdin?.end(input)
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

// Контуры TypeScript — конфигами репо: коду кабинета не видны глобалы Node и Vitest, тестам — Node, ключ env вне
// списка — ошибка. tsbuildinfo репо не переписывается: incremental у фикстур выключен.
async function typescript() {
  const runs = await Promise.all(
    ['app', 'test'].map((contour) =>
      run(
        bin('tsc'),
        ['-p', join(fixtures, `types/tsconfig.${contour}.json`), '--pretty', 'false'],
        root,
      ),
    ),
  )
  return runs.flatMap(({ stdout }) =>
    [...stdout.matchAll(/^(.+?)\(\d+,\d+\): error (TS\d+):/gm)].map(
      ([, file, code]) => `${relative(join(fixtures, 'types'), join(root, file))}  ${code}`,
    ),
  )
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

// Vitest — конфигом репо: окружение, setupFiles, allowOnly, requireAssertions и репортёр «тест не идёт или ждёт
// падения».
// Исход — код выхода, строки репортёра, упавшие тесты с первой строкой ошибки и число прошедших.
async function vitest(temp) {
  const json = join(temp, 'vitest.json')
  const { code, stderr } = await run(
    bin('vitest'),
    ['run', '--config', '.gate-fixtures/vitest.config.ts', `--outputFile=${json}`],
    root,
  )
  const lines = [`код ${code}`, recipe()]
  lines.push(...stderr.split('\n').filter((line) => /^Тест (не идёт|ждёт падения): /.test(line)))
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
        readFileSync(join(dir, tree), 'utf8').replace("path: '/learning'", "path: '/help'"),
      ),
    'страница без генерации': (dir) => writeFileSync(join(dir, 'src/pages/settings.tsx'), ROUTE),
    'страница удалена': (dir) => rmSync(join(dir, 'src/pages/_cabinet.learning.tsx')),
    'дерева нет': (dir) => rmSync(join(dir, tree)),
    'worker правлен': (dir) => appendFileSync(join(dir, worker), '\n'),
    'тест рядом со страницей': (dir) =>
      writeFileSync(join(dir, 'src/pages/login.test.tsx'), PAGE_TEST),
  }
  const runs = Object.entries(cases).map(([name, change], index) => {
    const dir = project(
      join(temp, `gen-${index}`),
      ['scripts/gen-check.mjs', 'tsr.config.json', 'src/pages', tree, worker],
      ['msw', '@tanstack'],
    )
    change(dir)
    return scenario(name, dir, process.execPath, ['scripts/gen-check.mjs'])
  })
  return (await Promise.all(runs)).flat()
}

// Раннер мутаций — на мини-проекте .gate-fixtures/mutate со своей спецификацией у каждого сценария: --check
// сверяет якоря и разбор, прогон --strict — убитая, убитая полным прогоном (тест читает файл с диска, related его
// не находит), выжившая, эквивалентная, неверная «=», правка, которая не разбирается, и устаревший якорь;
// расхождение спецификации без выживших --strict тоже красит.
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
    ['прогон --strict без выживших', 'strict', '--strict'],
  ]
  const runs = cases.map(([name, spec, flag], index) => {
    const dir = project(
      join(temp, `mutate-${index}`),
      ['scripts/mutate.mjs'],
      ['vitest', '@biomejs'],
    )
    cpSync(join(fixtures, 'mutate'), dir, {
      recursive: true,
      filter: (path) => !path.includes('/specs'),
    })
    cpSync(join(fixtures, `mutate/specs/${spec}.txt`), join(dir, 'scripts/mutants.txt'))
    return scenario(name, dir, process.execPath, ['scripts/mutate.mjs', flag])
  })
  return (await Promise.all(runs)).flat()
}

// Git мини-репо — без окружения и конфигов вызывающего (хук git задаёт GIT_DIR своего репо, переменная lefthook
// выключает или подменяет хук) и с одним временем коммитов.
const GIT_ENV = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.startsWith('GIT_') && !key.startsWith('LEFTHOOK'),
    ),
  ),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'gate',
  GIT_AUTHOR_EMAIL: 'gate@example.com',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'gate',
  GIT_COMMITTER_EMAIL: 'gate@example.com',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
}

function git(dir, ...args) {
  const result = spawnSync('git', args, { cwd: dir, env: GIT_ENV, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`check:gate: git ${args.join(' ')}: ${result.stderr}`)
  return result.stdout.trim()
}

// Правка дерева мини-репо: файлы (null — удалить) и, с сообщением, коммит всего дерева.
function change(dir, files, message) {
  for (const [path, content] of Object.entries(files)) {
    if (content === null) rmSync(join(dir, path))
    else {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), content)
    }
  }
  if (message === undefined) return undefined
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', message)
  return git(dir, 'rev-parse', 'HEAD')
}

// pre-push — настоящим `git push` через lefthook: мини-репо несёт lefthook.yml, .lefthook/, scripts/pre-push.sh и
// commitlint репо, гейт — `node check.mjs`, remote — локальный bare с базой в main. Сценарий добавляет коммиты (то,
// что уже в remote, — push до хуков) и отдаёт аргументы push; хуки ставятся после его коммитов. Так видно и то, что
// по форме конфига не видно: lefthook пропускает команду pre-push без «push files» — у HEAD нет правок, сумма
// правок пуста, коммиты только удаляют файлы. Исход — код push, строки хука и гейта мини-репо, принял ли remote.
async function push(temp) {
  const { packageManager } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const cases = {
    // Коммит, который уже в ветке remote, не судится; ветка и тег на одном коммите — один прогон гейта.
    'зелёный push': (dir) => {
      change(dir, { 'src/index.mjs': 'export const value = 2\n' }, 'Старое сообщение')
      git(dir, 'push', '-q', 'origin', 'main')
      change(dir, { 'src/index.mjs': 'export const value = 3\n' }, 'feat: значение 3')
      git(dir, 'tag', '-a', 'v1.0.0', '-m', 'v1.0.0')
      return ['main', 'v1.0.0']
    },
    'ошибка в коммите, правка в дереве': (dir) => {
      change(dir, { 'src/index.mjs': '// ОШИБКА\n' }, 'feat: значение с ошибкой')
      change(dir, { 'src/index.mjs': 'export const value = 3\n' })
      return ['main']
    },
    'забытый git add': (dir) => {
      writeFileSync(join(dir, 'src/helper.mjs'), 'export const helper = 1\n')
      writeFileSync(join(dir, 'src/index.mjs'), "export { helper } from './helper.mjs'\n")
      git(dir, 'add', 'src/index.mjs')
      git(dir, 'commit', '-q', '-m', 'feat: помощник')
      return ['main']
    },
    // Следующий коммит убирает всё, что добавил первый: сумма правок push пуста.
    'секрет в промежуточном коммите': (dir) => {
      const keys = {
        'deploy.pem': 'ключ\n',
        'config/.env.local': 'TOKEN=1\n',
        '.env.example': 'TOKEN=\n',
      }
      change(dir, keys, 'feat: ключи')
      change(
        dir,
        Object.fromEntries(Object.keys(keys).map((path) => [path, null])),
        'fix: ключи убраны',
      )
      return ['main']
    },
    'сообщение не по правилу': (dir) => {
      change(dir, { 'src/index.mjs': 'export const value = 4\n' }, 'Добавил значение')
      return ['main']
    },
    'lock-файл не по package.json': (dir) => {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      pkg.dependencies = { 'left-pad': '^1.3.0' }
      change(dir, { 'package.json': JSON.stringify(pkg) }, 'feat: зависимость')
      return ['main']
    },
    // HEAD — main вровень с remote: у HEAD правок нет.
    'пушится не HEAD': (dir) => {
      git(dir, 'checkout', '-q', '-b', 'feature')
      change(dir, { 'src/index.mjs': '// ОШИБКА\n' }, 'feat: ветка с ошибкой')
      git(dir, 'checkout', '-q', 'main')
      return ['feature']
    },
    'коммит только удаляет файл': (dir) => {
      change(dir, { 'src/index.mjs': null }, 'refactor: модуль снят')
      return ['main']
    },
    'удаление ref': (dir) => {
      git(dir, 'push', '-q', 'origin', 'main:old')
      return [':old']
    },
  }
  const runs = Object.entries(cases).map(async ([name, scenario], index) => {
    const remote = join(temp, `push-${index}`, 'remote.git')
    const dir = project(
      join(temp, `push-${index}`, 'repo'),
      ['lefthook.yml', '.lefthook', 'scripts/pre-push.sh', '.commitlintrc.cjs'],
      ['@commitlint', 'lefthook'],
    )
    cpSync(join(fixtures, 'push'), dir, { recursive: true })
    change(dir, {
      'package.json': JSON.stringify({
        private: true,
        packageManager,
        scripts: { check: 'node check.mjs' },
      }),
      '.gitignore': 'node_modules\n',
    })
    git(dir, 'init', '-q', '--bare', '-b', 'main', remote)
    git(dir, 'init', '-q', '-b', 'main')
    change(dir, {}, 'chore: мини-репо')
    // Как у клона: main следит за origin/main, origin/HEAD — на main; по ним lefthook считает «push files».
    git(dir, 'remote', 'add', 'origin', remote)
    git(dir, 'push', '-q', '-u', 'origin', 'main')
    git(dir, 'remote', 'set-head', 'origin', 'main')
    const args = scenario(dir)
    const install = await run(bin('lefthook'), ['install'], dir, { env: GIT_ENV })
    if (install.code !== 0) throw new Error(`check:gate: lefthook install: ${install.stderr}`)
    const refs = git(remote, 'for-each-ref')
    const tree = git(dir, 'status', '--porcelain')
    const { code, stdout, stderr } = await run('git', ['push', 'origin', ...args], dir, {
      env: GIT_ENV,
    })
    const lines = `${stdout}${stderr}`
      .split('\n')
      .filter((line) => line.startsWith('pre-push:') || line.startsWith('check:'))
      .map((line) => line.replace(/\b[0-9a-f]{7,40}\b/g, '<sha>'))
    lines.push(git(remote, 'for-each-ref') === refs ? 'remote не изменился' : 'remote принял push')
    // Хук дерево не трогает: lefthook ставит скрипту бит исполнения сам, и неисполняемый в git скрипт после
    // первого push висит правкой.
    const after = git(dir, 'status', '--porcelain')
    if (after !== tree) lines.push(`push изменил дерево — ${after.replaceAll('\n', '; ')}`)
    return [`${name}: код ${code}`, ...lines.map((line) => `${name}: ${line}`)]
  })
  return (await Promise.all(runs)).flat()
}

// commitlint — конфигом репо, как хуки commit-msg и pre-push: нарушение — отказ с именем правила, законное
// сообщение (subject ровно 72 знака, строка тела ровно 100, строка соавтора) — пропуск. Иначе ослабленный
// .commitlintrc.cjs — длина subject, перечень типов, длина строки тела — прошёл бы молча.
async function commits() {
  const text = (length) => 'я'.repeat(length)
  const cases = {
    'без типа': 'Добавил страницу настроек',
    'тип вне перечня': 'wip: черновик',
    'регистр и точка': 'Feat(Auth): Добавить вход.',
    'subject в 73 знака': `feat: ${text(73)}`,
    'строка тела в 101 знак': `feat(auth): вход\n\n${text(101)}`,
    законное: `feat(profile): ${text(72)}\n\n${text(100)}\n\nCo-Authored-By: Claude <noreply@anthropic.com>`,
  }
  const runs = Object.entries(cases).map(async ([name, message]) => {
    const { code, stdout } = await run(bin('commitlint'), ['--cwd', root], root, {
      input: `${message}\n`,
    })
    const rules = [...stdout.matchAll(/^([✖⚠]).*\[([\w-]+)\]$/gm)].map(
      ([, sign, rule]) => `${sign} ${rule}`,
    )
    return [`${name}: код ${code}`, ...rules.map((rule) => `${name}: ${rule}`)]
  })
  return (await Promise.all(runs)).flat()
}

// .gitignore — по смыслу: файлы секретов и локальные конфиги хуков в git не попадают, шаблоны env и дерево
// маршрутов — попадают.
function ignore(temp) {
  const dir = join(temp, 'ignore')
  mkdirSync(dir)
  cpSync(join(root, '.gitignore'), join(dir, '.gitignore'))
  git(dir, 'init', '-q')
  const paths = [
    'deploy.pem',
    'certs/server.key',
    '.env',
    'config/.env.local',
    '.env.production',
    '.env.example',
    '.env.local.example',
    'lefthook-local.yml',
    '.lefthook-local.yaml',
    '.tanstack/tmp/route.tsx',
    'src/app/router/routeTree.gen.ts',
  ]
  return paths.map((path) => {
    const { status } = spawnSync('git', ['check-ignore', '--no-index', '-q', path], {
      cwd: dir,
      env: GIT_ENV,
    })
    return `${path}: ${status === 0 ? 'в игноре' : 'в git'}`
  })
}

// Покрытие и дым — по конфигам: пороги не ниже пола, объём — весь код src без исключений сверх поштучных, у дыма —
// forbidOnly.
async function floors() {
  const load = async (path) => (await import(pathToFileURL(join(root, path)).href)).default
  const coverage = (await load('vitest.config.ts')).test?.coverage ?? {}
  const thresholds = coverage.thresholds ?? {}
  const problems = Object.entries(FLOOR)
    .filter(([metric, floor]) => !(thresholds[metric] >= floor))
    .map(
      ([metric, floor]) =>
        `vitest.config.ts: порог ${metric} ${thresholds[metric] ?? 'не задан'} ниже пола ${floor}`,
    )
  const scope = `src/**/*.{${CODE.join(',')}}`
  if (coverage.include?.length !== 1 || coverage.include[0] !== scope) {
    problems.push(
      `vitest.config.ts: объём покрытия — ${JSON.stringify(coverage.include)}, а не ${scope}`,
    )
  }
  for (const path of coverage.exclude ?? []) {
    if (!UNCOVERED.includes(path)) {
      problems.push(`vitest.config.ts: ${path} вне объёма покрытия — не поштучное исключение rule`)
    }
  }
  if ((await load('e2e/playwright.config.ts')).forbidOnly !== true) {
    problems.push(
      'e2e/playwright.config.ts: forbidOnly выключен — test.only молча выключил бы остальной дым',
    )
  }
  return {
    problems,
    summary: 'пороги покрытия не ниже пола, объём — весь src, forbidOnly дыма включён',
  }
}

// Выбор файлов линтеров — по конфигам: из files.includes Biome и глобальных ignores ESLint вынуты только известные
// пути. Вид файла, снятый из выбора, ловят фикстуры; путь, вынутый из выбора, — только эта сверка: фикстура есть не
// у каждого каталога, а вынутый файл не судит ни одно правило линтера.
async function selection() {
  const text = readFileSync(join(root, 'biome.jsonc'), 'utf8')
  const { config } = ts.parseConfigFileTextToJson('biome.jsonc', text)
  const eslint = (await import(pathToFileURL(join(root, 'eslint.config.js')).href)).default
  // Глобальный ignores — блок без других ключей; ignores рядом с files сужает блок, а не выбор.
  const ignored = eslint
    .filter((block) => Object.keys(block).every((key) => key === 'ignores' || key === 'name'))
    .flatMap((block) => block.ignores)
  const problems = [
    ...(config.files?.includes ?? [])
      .filter((path) => path.startsWith('!') && !UNLINTED.biome.includes(path))
      .map((path) => `biome.jsonc: ${path} в files.includes — путь вне выбора Biome`),
    ...ignored
      .filter((path) => !UNLINTED.eslint.includes(path))
      .map((path) => `eslint.config.js: ${path} в ignores — путь вне выбора ESLint`),
  ]
  return {
    problems,
    summary: 'вне выбора линтеров — только сборка, отчёты, пакеты, сгенерированное и фикстуры',
  }
}

// Шаги гейта — по package.json: scripts.check — ровно шаги таблицы CLAUDE.md § Гейт и в том же порядке (по таблице
// работает агент), test — с покрытием, lint — без предупреждений: без этих флагов шаг судит меньше.
function steps() {
  const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const chain = scripts.check.split('&&').map((step) => step.trim().replace(/^pnpm /, ''))
  const doc = readFileSync(join(root, 'CLAUDE.md'), 'utf8')
  const section = /^### Гейт\n([\s\S]*?)^#/m.exec(doc)?.[1] ?? ''
  const table = [...section.matchAll(/^\| `([^`]+)` \|/gm)].map(([, step]) => step)
  const problems = []
  if (chain.join(' ') !== table.join(' ')) {
    problems.push(
      `package.json: шаги check — ${chain.join(', ')}; таблица CLAUDE.md § Гейт — ${table.join(', ')}`,
    )
  }
  const flags = { test: ['--coverage'], lint: ['--error-on-warnings', '--max-warnings 0'] }
  for (const [step, required] of Object.entries(flags)) {
    for (const flag of required) {
      if (!scripts[step]?.includes(flag))
        problems.push(`package.json: в scripts.${step} нет ${flag}`)
    }
  }
  return {
    problems,
    summary: `шаги check — по таблице CLAUDE.md (${chain.length}), test — с покрытием, lint — без предупреждений`,
  }
}

// Валидатор планов — на мини-репо .gate-fixtures/plans: проверка (каждая ошибка формы и план вне модели), сводка
// для /smartdev и Handoff для /release; без backlog.md — отказ. Git не поднимается выше каталога сценария: корень
// валидатор берёт из git.
async function plans(temp) {
  const validate = async (name, dir, args = []) => {
    const { code, stdout } = await run(
      'bash',
      [join(root, 'scripts/validate-plan.sh'), ...args],
      dir,
      {
        env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir) },
      },
    )
    return [
      `${name}: код ${code}`,
      ...stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => `${name}: ${line}`),
    ]
  }
  const fixture = join(fixtures, 'plans')
  const bare = join(temp, 'plans', 'repo')
  const valid = '.claude/plans/add-settings.md'
  mkdirSync(dirname(join(bare, valid)), { recursive: true })
  cpSync(join(fixture, valid), join(bare, valid))
  const runs = await Promise.all([
    validate('проверка', fixture),
    validate('сводка', fixture, ['--summary']),
    validate('handoff', fixture, ['--handoff']),
    validate('без backlog.md', bare),
  ])
  return runs.flat()
}

// Хуки — по lefthook.yml репо без локальных слияний (lefthook dump в мини-репо): хук без lefthook — отказ, pre-commit —
// последовательно, с каждым шагом, Biome и ESLint — по тем же видам файлов, что pnpm lint (glob с каталогом или
// exclude сужают выбор), commit-msg — commitlint. pre-push судят сценарии push: настоящим git push.
async function hooks(temp) {
  const dir = join(temp, 'hooks')
  mkdirSync(dir)
  cpSync(join(root, 'lefthook.yml'), join(dir, 'lefthook.yml'))
  git(dir, 'init', '-q')
  const dump = await run(bin('lefthook'), ['dump', '--format=json'], dir, { env: GIT_ENV })
  if (dump.code !== 0) return { problems: [`lefthook dump: ${dump.stderr.trim()}`], summary: '' }
  const config = JSON.parse(dump.stdout)
  const step = (hook, text) =>
    Object.values(config[hook]?.commands ?? {}).find((command) => command.run?.includes(text))
  const problems = []
  if (config.assert_lefthook_installed !== true) {
    problems.push(
      'lefthook.yml: без assert_lefthook_installed хук без lefthook пропускает коммит и push',
    )
  }
  if (config['pre-commit']?.parallel === true) {
    problems.push(
      'lefthook.yml: pre-commit параллельно — Biome и ESLint перезапишут правки друг друга',
    )
  }
  for (const text of ['biome check', 'eslint', 'typecheck', 'steiger', 'validate-plan.sh']) {
    if (!step('pre-commit', text)) problems.push(`lefthook.yml: в pre-commit нет шага «${text}»`)
  }
  const extensions = (glob) => {
    const match = /^\*\.(?:\{([\w,]+)\}|(\w+))$/.exec(glob)
    return match ? (match[1] ?? match[2]).split(',') : []
  }
  for (const [text, kinds] of [
    ['biome check', BIOME],
    ['eslint', CODE],
  ]) {
    const { glob = [], exclude } = step('pre-commit', text) ?? {}
    const judged = glob.length === 0 ? kinds : glob.flatMap(extensions)
    const missing = kinds.filter((kind) => !judged.includes(kind)).map((kind) => `.${kind}`)
    if (missing.length > 0) {
      problems.push(
        `lefthook.yml: pre-commit «${text}» с glob ${glob.join(' ')} — мимо него ${missing.join(', ')}`,
      )
    }
    if (exclude !== undefined) {
      problems.push(`lefthook.yml: у pre-commit «${text}» exclude — файлы мимо pnpm lint`)
    }
  }
  if (!step('commit-msg', 'commitlint --edit')) {
    problems.push('lefthook.yml: commit-msg не судит сообщение commitlint')
  }
  return {
    problems,
    summary:
      'хук без lefthook — отказ, pre-commit — последовательно, по видам файлов pnpm lint, commit-msg — commitlint',
  }
}

// Guard-хук Claude Code: обход из guard.json — отказ (код 2: так Claude Code блокирует вызов), обычная работа —
// пропуск (0); хук подключён в .claude/settings.json — неподключённый не держит ничего.
async function guard() {
  const { block = [], allow = [] } = JSON.parse(readFileSync(join(fixtures, 'guard.json'), 'utf8'))
  const code = async (command) => {
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } })
    return (await run('bash', [join(root, '.claude/hooks/guard-bash.sh')], root, { input })).code
  }
  const [blocked, allowed] = await Promise.all([
    Promise.all(block.map(code)),
    Promise.all(allow.map(code)),
  ])
  const problems = [
    ...block
      .filter((_, index) => blocked[index] !== 2)
      .map((command) => `обход не заблокирован: ${JSON.stringify(command)}`),
    ...allow
      .filter((_, index) => allowed[index] !== 0)
      .map((command) => `обычная работа заблокирована: ${JSON.stringify(command)}`),
  ]
  if (block.length === 0) problems.push('guard.json без обходов — периметр не проверен')
  const settings = JSON.parse(readFileSync(join(root, '.claude/settings.json'), 'utf8'))
  const wired = settings.hooks?.PreToolUse?.some(
    (entry) =>
      entry.matcher === 'Bash' &&
      entry.hooks?.some((hook) => hook.command?.includes('.claude/hooks/guard-bash.sh')),
  )
  if (!wired)
    problems.push('.claude/settings.json: guard-bash.sh не подключён к PreToolUse для Bash')
  return {
    problems,
    summary: `обходов ${block.length} — отказ, обычных команд ${allow.length} — пропуск`,
  }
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

const LINTERS = ['biome', 'eslint', 'steiger', 'typescript']
const want = {}
for (const tool of LINTERS) {
  want[tool] = (expected[tool] ?? []).flatMap(({ file, rule, count = 1 }) =>
    Array.from({ length: count }, () => `${file}  ${rule}`),
  )
}
const SCRIPTS = ['vitest', 'gen', 'mutate', 'push', 'commitlint', 'ignore', 'plans']
for (const section of SCRIPTS) want[section] = expected[section] ?? []

const temp = mkdtempSync(join(tmpdir(), 'check-gate-'))
let found
let direct
try {
  const [b, e, s, t, v, g, m, p, c, l, f, x, r, h] = await Promise.all([
    biome(),
    eslint(),
    steiger(),
    typescript(),
    vitest(temp),
    gen(temp),
    mutate(temp),
    push(temp),
    commits(),
    plans(temp),
    floors(),
    selection(),
    guard(),
    hooks(temp),
  ])
  found = {
    biome: b,
    eslint: e,
    steiger: s,
    typescript: t,
    vitest: v,
    gen: g,
    mutate: m,
    push: p,
    commitlint: c,
    ignore: ignore(temp),
    plans: l,
  }
  direct = { пол: f, выбор: x, шаги: steps(), guard: r, хуки: h }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
for (const section of SCRIPTS) {
  found[section] = found[section].map((line) => expectedKey(line, want[section]))
}

let problems = 0
for (const [name, { problems: lines, summary }] of Object.entries(direct)) {
  problems += lines.length
  console.info(
    lines.length === 0
      ? `✓ ${name}: ${summary}`
      : `✗ ${name}:\n${lines.map((line) => `  ✗ ${line}`).join('\n')}`,
  )
}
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
