import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

test('База знаний: статья с доски с рисунками, «Открыть тестовую карту» ведёт на карту', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  // «В этой статье» — от ширины 1440.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/learning')

  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
  const article = page.getByRole('region', { name: 'Что такое карта — за минуту' })
  await expect(article.getByText('1 минута чтения')).toBeVisible()
  await expect(article.getByRole('img', { name: /^Четыре дорожки по порядку/ })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'В этой статье' })).toBeVisible()
  await expectAccessible(page, '/learning')

  await page.getByRole('button', { name: 'Открыть тестовую карту' }).click()
  await expect(page).toHaveURL('/projects/stit-core/maps/kak-rabotat')
})
