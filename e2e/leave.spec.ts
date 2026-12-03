import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test('уход с незаписанной правкой: ссылка, «Назад» и «Вперёд» спрашивают окном кабинета, «Остаться» оставляет экран и адрес', async ({
  page,
  api,
}) => {
  await api.scenario('populated')
  // Запись до карты — для «Назад», после неё — для «Вперёд».
  await page.goto('/projects/clinic')
  await page
    .getByRole('article', { name: 'Запись к врачу' })
    .getByRole('link', { name: 'Запись к врачу' })
    .click()
  const map = page.getByRole('region', { name: 'Запись к врачу' })
  await expect(map).toBeVisible()
  const help = page
    .getByRole('navigation', { name: 'Разделы' })
    .getByRole('link', { name: 'Помощь' })
  await help.click()
  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeVisible()
  await page.evaluate(() => history.back())
  await expect(map).toBeVisible()
  await expect(page).toHaveURL(CLINIC)

  // Правка не записана: сервер не ответил.
  await page.route('**/api/projects/*/maps/*/changes', (route) => route.abort())
  await page.getByRole('button', { name: 'Добавить' }).click()
  await page.getByRole('menuitem', { name: 'Точка' }).click()
  await page.keyboard.press('Enter')
  await page.getByRole('textbox', { name: 'Имя точки' }).fill('Звонок в клинику')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('banner').getByText('Правка не записана')).toBeVisible()

  const dialog = page.getByRole('dialog', { name: 'Уйти без правки?' })
  const stay = dialog.getByRole('button', { name: 'Остаться' })
  await help.click()
  await expect(stay).toBeFocused()
  await expectAccessible(page, 'окно ухода без правки')
  await stay.click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(CLINIC)

  // «Вперёд» — первым: после него «Назад» снова спрашивает, история не сбилась.
  for (const leave of [() => history.forward(), () => history.back()]) {
    await page.evaluate(leave)
    await expect(stay).toBeFocused()
    await stay.click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(CLINIC)
    await expect(map).toBeVisible()
  }
  await page.evaluate(() => history.back())
  await expect(stay).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(CLINIC)

  // Закрытие вкладки спрашивает сам браузер; отказ оставляет на карте.
  const asked = new Promise<string>((resolve) => {
    page.once('dialog', (question) => {
      resolve(question.type())
      void question.dismiss()
    })
  })
  await page.close({ runBeforeUnload: true })
  expect(await asked).toBe('beforeunload')
  await expect(map).toBeVisible()

  await help.click()
  await dialog.getByRole('button', { name: 'Уйти без правки' }).click()
  await expect(page).toHaveURL('/learning')
  await expect(page.getByRole('heading', { level: 1, name: 'База знаний' })).toBeFocused()

  // Вернулись — на карте записанное: брошенной точки нет.
  await page.evaluate(() => history.back())
  await expect(map.getByRole('button', { name: /^Точка «Хочу к врачу!»$/ }).first()).toBeVisible()
  await expect(map.getByRole('button', { name: 'Точка «Звонок в клинику»' })).toHaveCount(0)
})
