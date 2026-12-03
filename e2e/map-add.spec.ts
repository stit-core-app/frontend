import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

test('добавить точку: место под указателем, имя, запись; точка на карте и после перезагрузки', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.getByRole('menu', { name: 'Добавить' })).toBeVisible()
  await expectAccessible(page, 'меню видов элемента')
  await page.getByRole('menuitem', { name: 'Точка' }).click()

  const mode = 'Выберите место нового элемента: нажатием или стрелками и Enter'
  await expect(page.getByRole('status').filter({ hasText: mode })).toBeVisible()
  const place = page.getByRole('button', { name: mode })
  await expect(place).toBeFocused()
  await expectAccessible(page, 'выбор места')
  // Место — под указателем: середина окна карты, лист выбора места лежит поверх всей карты.
  const view = await page.getByRole('region', { name: 'Запись к врачу' }).boundingBox()
  expect(view).not.toBeNull()
  await page.mouse.click(
    (view?.x ?? 0) + (view?.width ?? 0) / 2,
    (view?.y ?? 0) + (view?.height ?? 0) / 2,
  )

  const field = page.getByRole('textbox', { name: 'Имя точки' })
  await expect(field).toBeFocused()
  await expectAccessible(page, 'поле имени новой точки')
  await field.fill('Звонок в клинику')
  await page.keyboard.press('Enter')

  const sign = page.getByRole('button', { name: 'Точка «Звонок в клинику»' })
  await expect(sign).toBeFocused()
  await expect(page.getByRole('banner').getByText(/^Записано в \d\d:\d\d$/)).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Точка «Звонок в клинику»' })).toBeVisible()
})

test('Esc выходит из выбора места, фокус — снова на кнопке добавления', async ({ page }) => {
  const add = page.getByRole('button', { name: 'Добавить' })
  await add.click()
  await page.getByRole('menuitem', { name: 'Событие' }).press('Enter')
  await expect(page.getByRole('button', { name: /^Выберите место нового элемента/ })).toBeFocused()

  await page.keyboard.press('Escape')

  await expect(page.getByRole('button', { name: /^Выберите место нового элемента/ })).toHaveCount(0)
  await expect(add).toBeFocused()
})

test('Ctrl+Z отменяет записанную точку: её нет и после перезагрузки', async ({ page }) => {
  await page.getByRole('button', { name: 'Добавить' }).click()
  await page.getByRole('menuitem', { name: 'Точка' }).click()
  await page.keyboard.press('Enter')
  await page.getByRole('textbox', { name: 'Имя точки' }).fill('Звонок в клинику')
  await page.keyboard.press('Enter')
  const sign = page.getByRole('button', { name: 'Точка «Звонок в клинику»' })
  await expect(sign).toBeFocused()

  await page.keyboard.press('ControlOrMeta+z')

  await expect(sign).toHaveCount(0)
  await expect(page.getByRole('banner').getByText(/^Записано в \d\d:\d\d$/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Точка «Звонок в клинику»' })).toHaveCount(0)
})
