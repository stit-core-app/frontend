import type { Page } from '@playwright/test'
import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

const tool = (page: Page, name: string | RegExp) =>
  page.getByRole('toolbar', { name: 'Инструменты карты' }).getByRole('button', { name })

test('«Что разобрать»: правки, находки и зоны; ответ на находку и его отмена', async ({ page }) => {
  await tool(page, 'Что разобрать. Правки: 2, находки: 4, зоны и пятна: 2').click()
  const view = page.getByRole('complementary', { name: 'Что разобрать' })
  await expect(view.getByRole('button', { name: 'Находки проверки: 4' })).toBeVisible()
  await expect(view.getByRole('button', { name: 'Неразобранные правки: 2' })).toBeVisible()
  await expectAccessible(page, 'что разобрать')

  await view.getByRole('button', { name: /Дозвон в клинику/ }).click()
  await expect(view.getByText('Чем грозит')).toBeVisible()
  await view.getByRole('radio', { name: 'Так задумано' }).check()
  await view.getByRole('button', { name: 'Ответить' }).click()
  await expect(view.getByText('Напишите почему: без этого ответ не записать')).toBeVisible()
  await view.getByRole('textbox', { name: 'Почему' }).fill('Так называет регистратура')
  await view.getByRole('button', { name: 'Ответить' }).click()
  await expect(view.getByRole('button', { name: 'Отменить' })).toBeVisible()
  await expect(tool(page, /находки: 3/)).toBeVisible()
  await expectAccessible(page, 'ответ на находку')

  await view.getByRole('button', { name: 'Отменить' }).click()
  await expect(view.getByRole('button', { name: 'Ответить' })).toBeVisible()
  await expect(view.getByRole('radio', { name: 'Так задумано' })).toBeChecked()
  await expect(view.getByRole('textbox', { name: 'Почему' })).toHaveValue(
    'Так называет регистратура',
  )
  await expect(tool(page, /находки: 4/)).toBeVisible()

  await view.getByRole('button', { name: 'Открыть элемент: Дозвон в клинику' }).click()
  await expect(page).toHaveURL(/\/elements\/point-3$/)
  await page.getByRole('button', { name: 'Назад: Что разобрать' }).click()
  await expect(view.getByRole('button', { name: 'Находки проверки: 4' })).toBeVisible()
})
