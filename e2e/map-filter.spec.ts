import { expectAccessible } from './a11y'
import { expect, test } from './fixtures'

const CLINIC = '/projects/clinic/maps/zapis-k-vrachu'

test.beforeEach(async ({ page, api }) => {
  await api.scenario('populated')
  await page.goto(CLINIC)
  await expect(page.getByRole('region', { name: 'Запись к врачу' })).toBeVisible()
})

test('фильтр по каналам: выбранный канал — ярко, остальное бледнее; Esc закрывает окно, выбор остаётся', async ({
  page,
}, testInfo) => {
  const chip = page.getByRole('button', { name: 'Выделить узлы по каналам' })
  await expect(chip).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('filter-off.png') })

  await chip.click()
  const dialog = page.getByRole('dialog', { name: 'Каналы карты' })
  await expect(dialog.getByRole('button', { name: 'Сайт' })).toBeFocused()
  await expect(dialog.getByRole('group', { name: 'Почта' })).toHaveCount(0)
  await expectAccessible(page, 'окно «Каналы карты»')

  await dialog.getByRole('button', { name: 'Почта' }).click()
  const mailDirs = dialog.getByRole('group', { name: 'Почта' })
  await expect(mailDirs.getByRole('button', { name: 'Почта — на вход' })).toBeVisible()
  await expect(mailDirs.getByRole('button', { name: 'Почта — любое направление' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await mailDirs.getByRole('button', { name: 'Почта — на вход' }).click()

  await expect(dialog.getByRole('status')).toHaveText(/^Узлов с этими каналами: 1 из \d+$/)
  // Вход по почте — у «Получения результата»; «Хочу к врачу!» бледнее, но на месте.
  await expect(page.locator('.xpm-node[data-node="16"]')).toHaveCSS('opacity', '1')
  await expect(page.locator('.xpm-node[data-node="1"]')).toHaveCSS('opacity', '0.15')
  await page.screenshot({ path: testInfo.outputPath('filter-on.png') })

  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  const chosen = page.getByRole('button', { name: /^Каналы: выбрано 1, узлов с ними: 1 из \d+$/ })
  await expect(chosen).toBeFocused()
  await expect(page.locator('.xpm-node[data-node="1"]')).toHaveCSS('opacity', '0.15')
})
