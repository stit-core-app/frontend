import { expect, test } from '@playwright/test'

test.skip('пропуск', async ({ page }) => {
  await expect(page).toHaveTitle('кабинет')
})

test.fixme('заглушка', async ({ page }) => {
  await expect(page).toHaveTitle('кабинет')
})

test.describe
  .skip('группа', () => {
    test('внутри', async ({ page }) => {
      await expect(page).toHaveTitle('кабинет')
    })
  })

// biome-ignore lint/suspicious/noFocusedTests: директива в дыме
test.only('забытый only', async ({ page }) => {
  await expect(page).toHaveTitle('кабинет')
})

test('идёт', async ({ page }) => {
  await expect(page).toHaveTitle('кабинет')
})
