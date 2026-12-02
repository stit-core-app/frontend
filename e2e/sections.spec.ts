import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const MAP = '/projects/klinika/maps/zapis-k-vrachu'

for (const [path, heading] of [
  ['/learning', 'База знаний'],
  [`${MAP}/changes`, 'Неразобранные правки'],
  [`${MAP}/files`, 'Файлы карты «Запись к врачу»'],
  [`${MAP}/preps/pervaya`, 'Подготовка к встрече'],
  [`${MAP}/version`, 'Версия карты «Запись к врачу»'],
] as const) {
  test(`доступность ${path} — axe с контрастом`, async ({ page, api }) => {
    await api.scenario('authenticated')
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expectAccessible(page, path)
  })
}
