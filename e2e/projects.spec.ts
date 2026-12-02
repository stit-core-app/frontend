import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

for (const [path, heading] of [
  ['/', 'Проекты заказчиков'],
  ['/projects/klinika', 'Карты проекта «Клиника»'],
] as const) {
  test(`доступность ${path} — axe с контрастом`, async ({ page, api }) => {
    await api.scenario('authenticated')
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expectAccessible(page, path)
  })
}
