import type { Page } from '@playwright/test'
import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

const sign = (page: Page, id: string) => page.locator(`.xpm-node[data-node="${id}"] .xpm-sign`)

// Нажатие по месту знака: в выборе участка поверх карты лежит лист выбора, он и берёт точку под указателем.
const pressOn = (page: Page, id: string) => sign(page, id).click({ force: true })

test('серая зона из «Добавить»: две точки — запись и выбор; у недоступного пункта причина', async ({
  page,
}, testInfo) => {
  await page.screenshot({ path: testInfo.outputPath('zone-before.png') })

  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  const barrier = page.getByRole('menuitem', { name: 'Барьер' })
  await expect(barrier).toHaveAttribute('aria-disabled', 'true')
  await expect(barrier).toHaveAccessibleDescription('Сначала выберите точку')
  await page.screenshot({ path: testInfo.outputPath('add-menu.png') })

  await page.getByRole('menuitem', { name: 'Серая зона' }).click()
  const first = 'Выберите первую точку участка: нажатием или стрелками и Enter'
  await expect(page.getByRole('status').filter({ hasText: first })).toBeVisible()
  await pressOn(page, '4')
  const last = 'Выберите последнюю точку участка: нажатием или стрелками и Enter'
  await expect(page.getByRole('status').filter({ hasText: last })).toBeVisible()
  await pressOn(page, '5')

  await expect(page).toHaveURL(`${CLINIC}/elements/zone-z3`)
  await expect(page.locator('.xpm-zone-hit[data-zone="z3"]')).toHaveAttribute('data-on', 'true')
  await expect(page.getByRole('status').filter({ hasText: last })).toHaveCount(0)

  // Новая зона записана: после перехода на карту заново она на месте.
  await page.goto(CLINIC)
  await expect(page.locator('.xpm-zone-hit[data-zone="z3"]')).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('zone-after.png') })
})

test('барьер к выбранной точке: поле «Что мешает» у знака, Enter — барьер на карте, фокус снова на точке', async ({
  page,
}) => {
  const point = sign(page, '1')
  await point.click()

  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Барьер' }).click()
  // Поле у знака — на карте: у панели точки свои поля барьеров с тем же именем.
  const field = page
    .getByRole('region', { name: 'Запись к врачу' })
    .getByRole('textbox', { name: 'Что мешает' })
  await expect(field).toBeFocused()
  await expectAccessible(page, 'поле барьера у точки')
  await field.fill('Нет свободных окон')
  await page.keyboard.press('Enter')

  await expect(field).toHaveCount(0)
  await expect(point).toBeFocused()
  await expect(page.getByText('Нет свободных окон').filter({ visible: true }).first()).toBeVisible()
})
