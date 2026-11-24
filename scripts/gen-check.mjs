// Шаг гейта gen:check: сгенерированные файлы в репо совпадают со свежей генерацией. Дерево маршрутов
// сверяется с выводом `tsr generate` по маршрутам из tsr.config.json, worker MSW — с файлом пакета msw.
// Генерация идёт в копии входов под node_modules/.cache: гейт файлы репо не пишет и ничего не чинит молча —
// расхождение красит шаг и называет команду, которая обновит файл.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const WORK = join(ROOT, 'node_modules/.cache/gen-check')

function freshRouteTree() {
  const config = JSON.parse(readFileSync(join(ROOT, 'tsr.config.json'), 'utf8'))
  rmSync(WORK, { recursive: true, force: true })
  mkdirSync(WORK, { recursive: true })
  cpSync(join(ROOT, 'tsr.config.json'), join(WORK, 'tsr.config.json'))
  cpSync(join(ROOT, config.routesDirectory), join(WORK, config.routesDirectory), {
    recursive: true,
  })
  mkdirSync(dirname(join(WORK, config.generatedRouteTree)), { recursive: true })
  const run = spawnSync(join(ROOT, 'node_modules/.bin/tsr'), ['generate'], {
    cwd: WORK,
    encoding: 'utf8',
  })
  // Вывод генератора нужен только при отказе: на успехе он печатает служебный шум Node.
  if (run.status !== 0)
    throw new Error(`tsr generate: код ${run.status}\n${run.stdout}${run.stderr}`)
  return {
    file: config.generatedRouteTree,
    fresh: readFileSync(join(WORK, config.generatedRouteTree)),
  }
}

function freshWorker() {
  const msw = dirname(createRequire(import.meta.url).resolve('msw/package.json'))
  return {
    file: 'public/mockServiceWorker.js',
    fresh: readFileSync(join(msw, 'lib/mockServiceWorker.js')),
  }
}

const checks = [
  { make: freshRouteTree, fix: 'pnpm gen' },
  { make: freshWorker, fix: 'pnpm gen:msw' },
]

let failed = 0
try {
  for (const { make, fix } of checks) {
    const { file, fresh } = make()
    const path = join(ROOT, file)
    if (!existsSync(path)) {
      console.error(`FAIL: ${file} нет — его создаёт ${fix}`)
      failed += 1
    } else if (!readFileSync(path).equals(fresh)) {
      console.error(`FAIL: ${file} не совпадает со свежей генерацией — ${fix} и коммит файла`)
      failed += 1
    }
  }
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`)
  failed += 1
} finally {
  rmSync(WORK, { recursive: true, force: true })
}
if (failed > 0) process.exit(1)
console.info(`OK: сгенерированных файлов ${checks.length}, совпадают со свежей генерацией`)
