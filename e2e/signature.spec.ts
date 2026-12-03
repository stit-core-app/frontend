import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

test('подпись из меню кабинета: окно и «Подпись задана»', async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto('/projects/clinic')
  await page
    .getByRole('navigation', { name: 'Разделы' })
    .getByRole('button', { name: 'Профиль' })
    .click()
  await page.getByRole('menuitem', { name: 'Подпись' }).click()

  const dialog = page.getByRole('dialog', { name: 'Задать подпись' })
  const field = dialog.getByRole('textbox', { name: 'Подпись' })
  await expect(field).toHaveValue('Я')
  await expectAccessible(page, 'окно подписи')

  await field.fill('аналитик студии')
  await dialog.getByRole('button', { name: 'Задать подпись' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Подпись задана')
  await dialog.getByRole('button', { name: 'Закрыть' }).click()
  await expect(dialog).toHaveCount(0)
})
