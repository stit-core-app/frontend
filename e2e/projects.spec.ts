import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

for (const [path, heading] of [
  ['/', 'Проекты заказчиков'],
  ['/projects/clinic', 'Карты проекта «Сеть клиник»'],
] as const) {
  test(`доступность ${path} — axe с контрастом`, async ({ page, api }) => {
    await api.scenario('populated')
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expectAccessible(page, path)
  })
}

test('проекты: строка заказчика открывает его карты', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/')
  await page.getByRole('link', { name: 'Сеть клиник clinic' }).click()
  await expect(page).toHaveURL('/projects/clinic')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Карты проекта «Сеть клиник»' }),
  ).toBeVisible()
})

test('карты проекта: поиск по названию, карточка открывает карту', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/projects/clinic')
  await page.getByRole('searchbox', { name: 'Найти карту' }).fill('запись')
  await expect(page.getByRole('article')).toHaveCount(1)
  const card = page.getByRole('article', { name: 'Запись к врачу' })
  await expect(card.getByText('Последняя правка: 30 ноября')).toBeVisible()
  await card.getByRole('link', { name: 'Запись к врачу' }).click()
  await expect(page).toHaveURL('/projects/clinic/maps/zapis-k-vrachu')
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})
