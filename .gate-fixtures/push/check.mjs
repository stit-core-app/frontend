// Гейт мини-репо сценариев pre-push: модуль кода загружается, строки-метки ошибки в коде нет.
import { readdirSync, readFileSync } from 'node:fs'

try {
  await import('./src/index.mjs')
} catch (error) {
  console.error(`check: модуль не загрузился — ${error.code}`)
  process.exit(1)
}
for (const file of readdirSync('src')) {
  if (readFileSync(`src/${file}`, 'utf8').includes('ОШИБКА')) {
    console.error(`check: ОШИБКА в src/${file}`)
    process.exit(1)
  }
}
console.info('check: зелёный')
